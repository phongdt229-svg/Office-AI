"""Nhà cung cấp AI: Gemini (REST) hoặc bộ giả lập khi chưa có API key."""

import base64
import hashlib
import io
import json
import math
import struct
import wave
import zlib
from dataclasses import dataclass

import httpx

from app.core.config import settings

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"
EMBED_DIMENSIONS = 768


class ProviderError(Exception):
    pass


@dataclass
class Usage:
    input: int = 0
    output: int = 0
    cached: int = 0


def parse_usage(body: dict) -> Usage:
    usage = body.get("usage", {})
    cached = usage.get("total_cached_tokens", 0)
    return Usage(
        input=max(usage.get("total_input_tokens", 0) - cached, 0),
        # token suy luận tính tiền như output
        output=usage.get("total_output_tokens", 0) + usage.get("total_thought_tokens", 0),
        cached=cached,
    )


def find_output(body: dict, kind: str) -> dict:
    found = None
    for step in body.get("steps", []):
        if step.get("type") == "model_output":
            for part in step.get("content", []):
                if part.get("type") == kind:
                    found = part
    if found is None:
        raise ProviderError(f"Phản hồi không có {kind} (status={body.get('status')})")
    return found


def estimate_tokens(text: str) -> int:
    return len(text) // 3 + 1


class GeminiProvider:
    simulated = False

    def _post(self, path: str, payload: dict) -> dict:
        try:
            res = httpx.post(
                f"{BASE_URL}/{path}",
                json=payload,
                headers={"x-goog-api-key": settings.gemini_api_key},
                timeout=180,
            )
            res.raise_for_status()
        except httpx.HTTPStatusError as e:
            raise ProviderError(f"Gemini {e.response.status_code}: {e.response.text[:300]}") from e
        except httpx.HTTPError as e:
            raise ProviderError(f"Không gọi được Gemini: {type(e).__name__}") from e
        return res.json()

    def json_text(self, model: str, prompt: str, schema: dict) -> tuple[dict, Usage]:
        body = self._post(
            "interactions",
            {
                "model": model,
                "input": prompt,
                "response_format": {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
            },
        )
        try:
            data = json.loads(find_output(body, "text")["text"])
        except json.JSONDecodeError as e:
            raise ProviderError("Gemini trả JSON không hợp lệ") from e
        return data, parse_usage(body)

    def speech(self, model: str, text: str) -> tuple[bytes, Usage]:
        body = self._post(
            "interactions",
            {
                "model": model,
                "input": [{"type": "user_input", "content": [{"type": "text", "text": text}]}],
                "response_format": {"type": "audio"},
                "generation_config": {"speech_config": [{"voice": settings.tts_voice}]},
            },
        )
        return base64.b64decode(find_output(body, "audio")["data"]), parse_usage(body)

    def image(self, model: str, prompt: str) -> tuple[bytes, Usage]:
        body = self._post(
            "interactions",
            {
                "model": model,
                "input": prompt,
                "response_format": {
                    "type": "image",
                    "aspect_ratio": "9:16",
                    "mime_type": "image/png",
                    "image_size": "1K",
                },
            },
        )
        return base64.b64decode(find_output(body, "image")["data"]), parse_usage(body)

    def embed(self, model: str, text: str) -> tuple[list[float], Usage]:
        body = self._post(
            f"models/{model}:embedContent",
            {"content": {"parts": [{"text": text}]}, "output_dimensionality": EMBED_DIMENSIONS},
        )
        values = body.get("embedding", {}).get("values") or body["embeddings"][0]["values"]
        # API không trả usage cho embedding
        return values, Usage(input=estimate_tokens(text))


def _png(width: int, height: int, rgb: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    rows = (b"\x00" + rgb * width) * height
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
    )


class FakeProvider:
    """Kết quả xác định theo đầu vào, dùng cho phát triển và test."""

    simulated = True

    def json_text(self, model: str, prompt: str, schema: dict) -> tuple[dict, Usage]:
        topic = prompt.rsplit("CHỦ ĐỀ:", 1)[-1].strip().splitlines()[0][:120]
        if schema.get("title") == "Plan":
            data = {"brief": f"Làm video ngắn, dễ hiểu về {topic}"}
            return data, Usage(estimate_tokens(prompt), estimate_tokens(data["brief"]))
        data = {
            "hook": f"Bạn đã biết về {topic} chưa?",
            "scenes": [
                {
                    "visual_prompt": f"Cảnh {i} về {topic}",
                    "voiceover_text": line,
                    "duration_sec": 3,
                }
                for i, line in enumerate(
                    [f"Bạn đã biết về {topic} chưa?", "Đây là nội dung giả lập.", "Mua ngay nhé."],
                    start=1,
                )
            ],
            "caption": f"{topic} (bản giả lập)",
            "hashtags": ["#demo"],
        }
        output = estimate_tokens(json.dumps(data, ensure_ascii=False))
        return data, Usage(estimate_tokens(prompt), output)

    def speech(self, model: str, text: str) -> tuple[bytes, Usage]:
        seconds = min(max(len(text) / 15, 1), 8)
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(24000)
            wav.writeframes(b"\x00\x00" * int(24000 * seconds))
        return buffer.getvalue(), Usage(estimate_tokens(text), int(seconds * 25))

    def image(self, model: str, prompt: str) -> tuple[bytes, Usage]:
        color = bytes(b // 2 for b in hashlib.sha256(prompt.encode()).digest()[:3])
        return _png(540, 960, color), Usage(estimate_tokens(prompt), 1120)

    def embed(self, model: str, text: str) -> tuple[list[float], Usage]:
        vector = [0.0] * EMBED_DIMENSIONS
        for word in text.lower().split():
            digest = hashlib.sha256(word.encode()).digest()
            vector[int.from_bytes(digest[:4], "big") % EMBED_DIMENSIONS] += 1
        norm = math.sqrt(sum(v * v for v in vector)) or 1
        return [v / norm for v in vector], Usage(estimate_tokens(text))


class FreeProvider(FakeProvider):
    """Giả lập khi đang có key thật: không tốn tiền nên ghi chi phí 0."""

    def json_text(self, model: str, prompt: str, schema: dict) -> tuple[dict, Usage]:
        return super().json_text(model, prompt, schema)[0], Usage()

    def speech(self, model: str, text: str) -> tuple[bytes, Usage]:
        return super().speech(model, text)[0], Usage()

    def image(self, model: str, prompt: str) -> tuple[bytes, Usage]:
        return super().image(model, prompt)[0], Usage()

    def embed(self, model: str, text: str) -> tuple[list[float], Usage]:
        return super().embed(model, text)[0], Usage()


class ScriptOnlyProvider(GeminiProvider):
    """Gemini viết chữ; giọng đọc và hình (phần đắt nhất) thì giả lập."""

    def speech(self, model: str, text: str) -> tuple[bytes, Usage]:
        return FreeProvider().speech(model, text)

    def image(self, model: str, prompt: str) -> tuple[bytes, Usage]:
        return FreeProvider().image(model, prompt)


def get_provider(mode: str = "full") -> GeminiProvider | FakeProvider:
    if not settings.use_gemini:
        return FakeProvider()
    if mode == "fake":
        return FreeProvider()
    return ScriptOnlyProvider() if mode == "script" else GeminiProvider()
