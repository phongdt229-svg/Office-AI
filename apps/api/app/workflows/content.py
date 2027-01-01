"""Pipeline: chống trùng -> kịch bản -> giọng đọc + hình -> ghép video -> chờ duyệt."""

import hashlib
import json
import logging
import re
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Agent,
    Analytics,
    BrandKit,
    ContentItem,
    Department,
    Product,
    RunStep,
    SceneAsset,
    Workflow,
    WorkflowRun,
)
from app.services import ai, media, notifications, storage
from app.services.providers import ProviderError, Usage, estimate_tokens

log = logging.getLogger(__name__)
# Khoảng cách cosine nhỏ hơn ngưỡng này coi là trùng ý tưởng
DUPLICATE_DISTANCE = 0.08


class PipelineError(Exception):
    pass


class Plan(BaseModel):
    """Phân công của quản lý; tên để trống hoặc sai thì giữ người mặc định theo vai."""

    brief: str = Field(max_length=1000)
    writer: str = ""
    media: str = ""
    editor: str = ""


class Scene(BaseModel):
    visual_prompt: str = Field(min_length=1, max_length=1000)
    voiceover_text: str = Field(min_length=1, max_length=600)
    duration_sec: float = Field(gt=0, le=60)


class Script(BaseModel):
    hook: str
    scenes: list[Scene] = Field(min_length=1, max_length=8)
    caption: str = Field(max_length=2000)
    hashtags: list[str] = Field(max_length=15)


def banned_in(content: str, banned: list[str]) -> list[str]:
    content = content.lower()
    return [
        word
        for word in banned
        if word.strip() and re.search(rf"(?<!\w){re.escape(word.strip().lower())}(?!\w)", content)
    ]


def find_banned(script: Script, banned: list[str]) -> list[str]:
    spoken = [s.voiceover_text for s in script.scenes]
    return banned_in(" ".join([script.hook, script.caption, *script.hashtags, *spoken]), banned)


def apply_pronunciation(line: str, dictionary: dict[str, str]) -> str:
    """Chỉ áp dụng cho giọng đọc, phụ đề giữ nguyên chữ gốc."""
    if not dictionary:
        return line
    lookup = {k.lower(): v for k, v in dictionary.items() if k}
    pattern = "|".join(re.escape(k) for k in sorted(lookup, key=len, reverse=True))
    return re.sub(
        rf"(?<!\w)({pattern})(?!\w)", lambda m: lookup[m[1].lower()], line, flags=re.IGNORECASE
    )


def input_hash(*parts: str) -> str:
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def create_run(
    db: Session, workspace_id: uuid.UUID, topic: str, product_id=None, triggered_by="manual"
) -> ContentItem:
    workflow = db.scalar(select(Workflow).where(Workflow.workspace_id == workspace_id).limit(1))
    if workflow is None:
        workflow = Workflow(workspace_id=workspace_id, name="Sản xuất video")
        db.add(workflow)
        db.flush()
    run = WorkflowRun(workflow_id=workflow.id, triggered_by=triggered_by)
    db.add(run)
    db.flush()
    item = ContentItem(workspace_id=workspace_id, run_id=run.id, topic=topic, product_id=product_id)
    db.add(item)
    db.commit()
    return item


class Pipeline:
    def __init__(self, db: Session, content: ContentItem, agent_id: uuid.UUID | None):
        self.db = db
        self.content = content
        self.workspace_id = content.workspace_id
        self.chosen_id = agent_id
        self.brief = ""
        self.manager, self.staff = self._staff()
        self.writer, self.producer, self.editor = self._team(agent_id)
        self.agent: Agent | None = None  # người đang làm bước hiện tại
        self.kit = db.scalar(select(BrandKit).where(BrandKit.workspace_id == self.workspace_id))
        self.product = db.get(Product, content.product_id) if content.product_id else None

    def _staff(self) -> tuple[Agent | None, list[Agent]]:
        """Tách quản lý khỏi những người trực tiếp làm; chỉ có quản lý thì quản lý tự làm."""
        agents = self.db.scalars(
            select(Agent)
            .join(Department)
            .where(Department.workspace_id == self.workspace_id)
            .order_by(Agent.created_at)
        ).all()
        manager = next((a for a in agents if a.pipeline_role == "manager"), None)
        staff = [a for a in agents if a.pipeline_role != "manager"]
        return manager, staff or list(agents)

    def _team(self, agent_id) -> tuple[Agent | None, Agent | None, Agent | None]:
        """Người viết, người làm hình và giọng, người dựng. Thiếu vai thì người trước làm luôn."""
        agents = self.staff

        def pick(role, fallback):
            return next((a for a in agents if a.pipeline_role == role), fallback)

        chosen = next((a for a in agents if a.id == agent_id), None)
        writer = chosen or pick("writer", agents[0] if agents else None)
        producer = pick("media", writer)
        return writer, producer, pick("editor", producer)

    def call(self, model: str, estimate: Usage, request):
        return ai.call(
            self.db,
            self.workspace_id,
            model,
            estimate,
            request,
            run_id=self.content.run_id,
            agent_id=self.agent.id if self.agent else None,
        )

    def step(self, name: str, agent: Agent | None, action: str, work):
        if self.agent and agent is not self.agent:  # chuyển giao: người trước rảnh tay
            self.agent.status, self.agent.current_action = "idle", "idle"
        self.agent = agent
        record = RunStep(
            run_id=self.content.run_id,
            agent_id=agent.id if agent else None,
            step_type=name,
            status="running",
            started_at=datetime.now(UTC),
        )
        self.db.add(record)
        self.set_agent("working", action)
        try:
            work()
        except Exception as e:
            self.db.rollback()
            record.status, record.error_message = "failed", str(e)[:500]
            record.completed_at = datetime.now(UTC)
            self.db.add(record)
            self.db.commit()
            raise
        record.status, record.completed_at = "completed", datetime.now(UTC)
        self.db.commit()

    def set_agent(self, status: str, action: str) -> None:
        if self.agent:
            self.agent.status, self.agent.current_action = status, action
        self.db.commit()

    def check_duplicate(self) -> None:
        topic = self.content.topic
        vector = self.call(
            settings.embed_model,
            Usage(input=estimate_tokens(topic)),
            lambda p, model: p.embed(model, topic),
        )
        params = {"v": str(vector), "w": self.workspace_id, "id": self.content.id}
        distance = self.db.scalar(
            text(
                "SELECT min(idea_embedding <=> CAST(:v AS vector)) FROM content_items "
                "WHERE workspace_id = :w AND id <> :id AND approval_status <> 'rejected' "
                "AND video_url IS NOT NULL"
            ),
            params,
        )
        if distance is not None and distance < DUPLICATE_DISTANCE:
            raise PipelineError("Chủ đề này trùng với nội dung đã làm")
        self.db.execute(
            text("UPDATE content_items SET idea_embedding = CAST(:v AS vector) WHERE id = :id"),
            params,
        )

    def plan(self) -> None:
        """Quản lý đọc chủ đề, giao việc cho từng người và dặn biên kịch."""
        roster = "\n".join(
            f"- {a.name}: {a.role_title}" + (f" (vai {a.pipeline_role})" if a.pipeline_role else "")
            for a in self.staff
        )
        prompt = "\n".join(
            [
                self.manager.system_prompt,
                "Phân công video ngắn: chọn tên người viết kịch bản (writer), làm hình và giọng "
                "đọc (media), dựng video (editor) từ danh sách, và viết yêu cầu ngắn gọn cho "
                "biên kịch (brief).",
                roster,
                f"CHỦ ĐỀ: {self.content.topic}",
            ]
        )
        data = self.call(
            self.manager.model_name,
            Usage(input=estimate_tokens(prompt), output=500),
            lambda p, m: p.json_text(m, prompt, Plan.model_json_schema()),
        )
        try:
            plan = Plan.model_validate(data)
        except ValidationError as e:
            raise PipelineError("Phân công của quản lý sai định dạng") from e
        self.brief = plan.brief
        by_name = {a.name: a for a in self.staff}
        if self.chosen_id is None:  # người dùng đã chỉ định thì quản lý không đổi
            self.writer = by_name.get(plan.writer, self.writer)
        self.producer = by_name.get(plan.media, self.producer)
        self.editor = by_name.get(plan.editor, self.editor)

    def build_prompt(self) -> str:
        parts = [
            self.agent.system_prompt
            if self.agent
            else "Bạn là biên kịch video ngắn cho TikTok và Facebook Reels.",
            "Viết kịch bản tiếng Việt gồm 3 đến 5 cảnh, mỗi cảnh 3 đến 8 giây. "
            "visual_prompt mô tả hình ảnh không có chữ.",
        ]
        if self.kit:
            parts.append(f"Thương hiệu: {self.kit.brand_name}. Giọng văn: {self.kit.tone_of_voice}")
            if self.kit.banned_keywords:
                parts.append("Tuyệt đối không dùng: " + ", ".join(self.kit.banned_keywords))
        if self.product:
            p = self.product
            parts.append(
                f"Sản phẩm: {p.name}. Giá: {p.price}. Điểm mạnh: {p.usp}. "
                f"Ưu đãi: {p.promotion_info}. Chỉ dùng thông tin này, không bịa thêm."
            )
        best = self.db.execute(
            select(ContentItem.script_json)
            .join(Analytics, Analytics.content_id == ContentItem.id)
            .where(
                ContentItem.workspace_id == self.workspace_id,
                Analytics.synced_at >= datetime.now(UTC) - timedelta(days=7),
                Analytics.views > 0,
            )
            .group_by(ContentItem.id)
            .order_by(func.sum(Analytics.views).desc())
            .limit(5)
        ).scalars()
        hooks = [script["hook"] for script in best if script]
        if hooks:
            parts.append("Câu mở đầu hiệu quả gần đây, học cách viết: " + " | ".join(hooks))
        if self.brief:
            parts.append(f"Yêu cầu từ quản lý: {self.brief}")
        parts.append(f"CHỦ ĐỀ: {self.content.topic}")
        return "\n".join(parts)

    def write_script(self) -> None:
        model = self.agent.model_name if self.agent else settings.text_model
        prompt = self.build_prompt()
        banned = self.kit.banned_keywords if self.kit else []
        for _ in range(2):
            data = self.call(
                model,
                Usage(input=estimate_tokens(prompt), output=2500),
                lambda p, m, prompt=prompt: p.json_text(m, prompt, Script.model_json_schema()),
            )
            try:
                script = Script.model_validate(data)
            except ValidationError as e:
                raise PipelineError("Kịch bản AI trả về sai định dạng") from e
            found = find_banned(script, banned)
            if not found:
                break
            prompt += f"\nBản trước dùng từ cấm ({', '.join(found)}). Viết lại."
        else:
            raise PipelineError(f"Kịch bản chứa từ cấm: {', '.join(found)}")
        self.content.script_json = script.model_dump()
        self.content.caption = script.caption
        self.content.hashtags = script.hashtags

    def asset(self, index: int, kind: str, key_hash: str, make) -> Path:
        """Dùng lại file nếu đầu vào không đổi."""
        row = self.db.scalar(
            select(SceneAsset).where(
                SceneAsset.content_id == self.content.id,
                SceneAsset.scene_index == index,
                SceneAsset.asset_type == kind,
            )
        )
        if row and row.input_hash == key_hash and storage.path_of(row.url).is_file():
            return storage.path_of(row.url)
        key = make()
        if row is None:
            row = SceneAsset(content_id=self.content.id, scene_index=index, asset_type=kind)
            self.db.add(row)
        row.url, row.input_hash = key, key_hash
        self.db.commit()
        return storage.path_of(key)

    def scene_image(self, index: int, scene: Scene) -> Path:
        photos = [
            k
            for k in (self.product.media_assets if self.product else [])
            if k.endswith((".jpg", ".png", ".webp", ".mp4"))
        ]
        if photos:  # ảnh/video quay thật của sản phẩm: đẹp hơn và không tốn tiền
            return storage.path_of(photos[index % len(photos)])
        prompt = f"{scene.visual_prompt}. Ảnh dọc, không có chữ."

        def make():
            data = self.call(
                settings.image_model,
                Usage(input=estimate_tokens(prompt), output=1300),
                lambda p, m: p.image(m, prompt),
            )
            return storage.save(self.workspace_id, "scenes", ".png", data)

        return self.asset(index, "image", input_hash(settings.image_model, prompt), make)

    def checked_script(self) -> Script:
        script = Script.model_validate(self.content.script_json)
        # Danh sách từ cấm có thể đã đổi sau khi viết kịch bản
        if found := find_banned(script, self.kit.banned_keywords if self.kit else []):
            raise PipelineError(f"Kịch bản chứa từ cấm: {', '.join(found)}")
        return script

    def scene_inputs(self, index: int, scene: Scene) -> tuple[Path, Path]:
        """Giọng đọc và hình của một cảnh; đã có thì dùng lại, không tính tiền lần nữa."""
        dictionary = self.kit.pronunciation_dict if self.kit else {}
        spoken = apply_pronunciation(scene.voiceover_text, dictionary)

        def make_audio():
            data = self.call(
                settings.tts_model,
                Usage(input=estimate_tokens(spoken), output=len(spoken) * 3),
                lambda p, m: p.speech(m, spoken),
            )
            return storage.save(self.workspace_id, "scenes", ".wav", data)

        audio_hash = input_hash(settings.tts_model, settings.tts_voice, spoken)
        audio = self.asset(index, "audio", audio_hash, make_audio)
        return audio, self.scene_image(index, scene)

    def make_media(self) -> None:
        for index, scene in enumerate(self.checked_script().scenes):
            self.scene_inputs(index, scene)

    def render(self) -> None:
        clips = []
        logo = storage.path_of(self.kit.logo_url) if self.kit and self.kit.logo_url else None
        for index, scene in enumerate(self.checked_script().scenes):
            audio, image = self.scene_inputs(index, scene)

            def make_clip(image=image, audio=audio, line=scene.voiceover_text):
                key, path = storage.new_path(self.workspace_id, "scenes", ".mp4")
                media.render_scene(image, audio, line, path, logo)
                return key

            clip_hash = input_hash(
                image.name, audio.name, scene.voiceover_text, logo.name if logo else ""
            )
            clips.append(self.asset(index, "clip", clip_hash, make_clip))
        key, path = storage.new_path(self.workspace_id, "videos", ".mp4")
        media.concat(clips, path)
        if self.kit and self.kit.music_url:
            mixed_key, mixed = storage.new_path(self.workspace_id, "videos", ".mp4")
            media.add_music(path, storage.path_of(self.kit.music_url), mixed)
            path.unlink()
            key = mixed_key
        self.content.video_url = key


def finish(db: Session, run_id: uuid.UUID, status: str) -> None:
    db.execute(update(WorkflowRun).where(WorkflowRun.id == run_id).values(status=status))
    db.commit()


def produce(db: Session, content_id: uuid.UUID, agent_id: uuid.UUID | None = None) -> None:
    content = db.get(ContentItem, content_id)
    if content is None:
        return
    pipeline = Pipeline(db, content, agent_id)
    run_id, workspace_id, topic = content.run_id, content.workspace_id, content.topic
    try:
        if content.script_json is None:
            if pipeline.manager:
                pipeline.step("plan", pipeline.manager, "Đang phân công việc", pipeline.plan)
            writer = pipeline.writer
            pipeline.step("dedupe", writer, "Đang kiểm tra ý tưởng", pipeline.check_duplicate)
            pipeline.step("script", writer, "Đang viết kịch bản", pipeline.write_script)
        producer, editor = pipeline.producer, pipeline.editor
        pipeline.step("media", producer, "Đang làm hình và giọng đọc", pipeline.make_media)
        pipeline.step("render", editor, "Đang dựng video", pipeline.render)
    except ai.BudgetExceeded as e:
        finish(db, run_id, "paused_budget")
        pipeline.set_agent("budget_paused", "idle")
        notifications.notify(db, workspace_id, f"⛔ Tạm dừng '{topic}': {e}")
        return
    except Exception as e:
        log.exception("Pipeline lỗi cho content %s", content_id)
        finish(db, run_id, "failed")
        pipeline.set_agent("error", "idle")
        if not isinstance(e, PipelineError | ProviderError | media.MediaError):
            raise
        return
    finish(db, run_id, "waiting_approval")
    pipeline.set_agent("waiting_approval", "idle")
    notifications.notify(db, workspace_id, f"🎬 Video '{topic}' đã xong, chờ duyệt.", content_id)
