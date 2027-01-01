"use client";

import { type FormEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { card, ErrorText, primary, secondary, Sheet } from "@/components/ui";
import { fileUrl } from "@/lib/api";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Scene = { voiceover_text: string; visual_prompt: string };
type Content = {
  id: string;
  topic: string;
  status: string;
  approval_status: string;
  error: string | null;
  cost_usd: string;
  script: { scenes: Scene[] } | null;
  caption: string | null;
  hashtags: string[];
  video: string | null;
};

const STATUS: Record<string, string> = {
  running: "Đang sản xuất...",
  waiting_approval: "Chờ duyệt",
  completed: "Đã duyệt",
  rejected: "Đã từ chối",
  failed: "Lỗi",
  paused_budget: "Tạm dừng vì ngân sách",
};

function Video({ path }: { path: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let objectUrl = "";
    fileUrl(path).then((u) => setUrl((objectUrl = u))).catch(() => setUrl(""));
    return () => URL.revokeObjectURL(objectUrl);
  }, [path]);
  if (!url) return <p className="text-sm text-slate-500">Đang tải video...</p>;
  return (
    <>
      <video src={url} controls playsInline className="mx-auto max-h-[60dvh] rounded-xl bg-black" />
      <a href={url} download="video.mp4" className="text-center text-indigo-600">Tải MP4</a>
    </>
  );
}

// Vuốt phải để duyệt, trái để từ chối
function useSwipe(onSwipe: (approve: boolean) => void) {
  const start = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  return {
    style: { transform: `translateX(${offset}px)`, touchAction: "pan-y" },
    onPointerDown: (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button, a, video")) return;
      start.current = e.clientX;
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current !== null) setOffset(e.clientX - start.current);
    },
    onPointerUp: () => {
      if (Math.abs(offset) > 120) onSwipe(offset > 0);
      start.current = null;
      setOffset(0);
    },
    onPointerCancel: () => {
      start.current = null;
      setOffset(0);
    },
  };
}

function Publish({ path, base }: { path: string; base: string }) {
  const accounts = useLoad<{ id: string; platform: string; account_name: string }[]>(`${base}/social-accounts`);
  const action = useAction();
  const [message, setMessage] = useState("");
  if (!accounts.data?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {accounts.data.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={action.busy}
          className={secondary}
          onClick={async () => {
            if (!window.confirm(`Đăng video này lên ${a.account_name}?`)) return;
            if (await action.run(() => send(path, "POST", { account_ids: [a.id] })))
              setMessage("Đã đưa vào hàng đợi, xem trạng thái ở Lịch nội dung.");
          }}
        >
          Đăng lên {a.account_name}
        </button>
      ))}
      <p className="text-sm text-slate-500">{message}</p>
      <ErrorText>{action.error}</ErrorText>
    </div>
  );
}

function Card({ item, base, reload }: { item: Content; base: string; reload: () => void }) {
  const action = useAction();
  const [editing, setEditing] = useState<number | null>(null);
  const pending = item.status === "waiting_approval";

  async function decide(approve: boolean) {
    if (!pending || action.busy) return;
    await action.run(() => send(`${base}/content/${item.id}/decision`, "POST", { approve }));
    reload();
  }
  const swipe = useSwipe(decide);

  async function saveScene(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const path = `${base}/content/${item.id}/scenes/${editing}`;
    if (await action.run(() => send(path, "PUT", body))) {
      setEditing(null);
      reload();
    }
  }

  return (
    <article className={`${card} flex flex-col gap-3`} {...(pending ? swipe : {})}>
      <header>
        <h2 className="font-semibold">{item.topic}</h2>
        <p className="text-sm text-slate-500">
          {STATUS[item.status] ?? item.status} · chi phí ${Number(item.cost_usd).toFixed(3)}
        </p>
      </header>
      <ErrorText>{item.error ?? ""}</ErrorText>
      {item.video && <Video path={`${base}/files/${item.video}`} />}
      {item.caption && <p className="text-sm">{item.caption} {item.hashtags.join(" ")}</p>}
      {item.script && item.status !== "running" && (
        <details>
          <summary className="cursor-pointer text-sm text-slate-600">Lời thoại {item.script.scenes.length} cảnh</summary>
          {item.script.scenes.map((scene, i) => (
            <div key={i} className="flex items-start gap-2 border-t border-slate-100 py-2 text-sm">
              <p className="flex-1">{scene.voiceover_text}</p>
              <button type="button" className="text-indigo-600" onClick={() => setEditing(i)}>Sửa</button>
            </div>
          ))}
        </details>
      )}
      <ErrorText>{action.error}</ErrorText>
      {item.approval_status === "approved" && <Publish base={base} path={`${base}/content/${item.id}/publish`} />}
      {pending && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={action.busy} className={secondary} onClick={() => decide(false)}>❌ Từ chối</button>
          <button type="button" disabled={action.busy} className={primary} onClick={() => decide(true)}>✅ Duyệt</button>
        </div>
      )}
      {["failed", "paused_budget", "running"].includes(item.status) && (
        <button
          type="button"
          disabled={action.busy || item.status === "running"}
          className={secondary}
          onClick={() => action.run(() => send(`${base}/content/${item.id}/retry`, "POST")).then(reload)}
        >
          {item.status === "running" ? "Đang xử lý" : "Chạy lại"}
        </button>
      )}
      {editing !== null && item.script && (
        <Sheet title={`Sửa cảnh ${editing + 1}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveScene} className="flex flex-col gap-3">
            <label className="text-sm">Lời thoại
              <textarea name="voiceover_text" rows={3} required defaultValue={item.script.scenes[editing].voiceover_text} className="field" />
            </label>
            <label className="text-sm">Mô tả hình ảnh
              <textarea name="visual_prompt" rows={3} required defaultValue={item.script.scenes[editing].visual_prompt} className="field" />
            </label>
            <ErrorText>{action.error}</ErrorText>
            <button disabled={action.busy} className={primary}>Dựng lại cảnh này</button>
          </form>
        </Sheet>
      )}
    </article>
  );
}

export default function ReviewPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const filters = useFilters();
  const content = useLoad<Content[]>(`${base}/content${filters.query}`, 4000);
  const products = useLoad<{ id: string; name: string }[]>(`${base}/products`);
  const costs = useLoad<{ estimate_per_video_usd: string; simulated: boolean }>(`${base}/costs`);
  const action = useAction();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const body = { topic: data.topic, product_id: data.product_id || null };
    if (await action.run(() => send(`${base}/content`, "POST", body))) form.reset();
    content.reload();
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Duyệt bài</h1>
      {costs.data?.simulated && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          Chế độ giả lập: video chỉ có nền màu, phụ đề và không có tiếng.
        </p>
      )}
      <form onSubmit={create} className={`${card} flex flex-col gap-2 lg:flex-row lg:items-center`}>
        <input name="topic" placeholder="Chủ đề hoặc từ khoá" required minLength={3} maxLength={255} className="field" />
        <select name="product_id" className="field">
          <option value="">Không gắn sản phẩm</option>
          {products.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <ErrorText>{action.error}</ErrorText>
        <button disabled={action.busy} className={`${primary} lg:shrink-0 lg:whitespace-nowrap`}>
          Tạo video{costs.data && ` (~$${Number(costs.data.estimate_per_video_usd).toFixed(2)})`}
        </button>
      </form>
      <FilterBar filters={filters} placeholder="Tìm theo chủ đề, caption" />
      <ErrorText>{content.error}</ErrorText>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {content.data?.map((item) => <Card key={item.id} item={item} base={base} reload={content.reload} />)}
      </div>
      {content.data?.length === 0 && (filters.active ? <NoResult /> : <p className="text-slate-500">Chưa có nội dung nào.</p>)}
    </section>
  );
}
