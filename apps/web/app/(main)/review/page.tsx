"use client";

import Link from "next/link";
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
  created_at: string;
};

// Trạng thái: [nhãn, màu nhãn]
const STATUS: Record<string, [string, string]> = {
  running: ["Đang sản xuất...", "bg-sky-100 text-sky-800"],
  waiting_approval: ["Chờ duyệt", "bg-amber-100 text-amber-800"],
  completed: ["Đã duyệt", "bg-emerald-100 text-emerald-800"],
  rejected: ["Đã từ chối", "bg-slate-200 text-slate-700"],
  failed: ["Lỗi", "bg-red-100 text-red-700"],
  paused_budget: ["Tạm dừng vì ngân sách", "bg-red-100 text-red-700"],
};
const statusOf = (status: string) => STATUS[status] ?? [status, "bg-slate-100 text-slate-700"];

const TABS: { id: string; label: string; statuses?: string[] }[] = [
  { id: "all", label: "Tất cả" },
  { id: "pending", label: "Chờ duyệt", statuses: ["waiting_approval"] },
  { id: "done", label: "Đã duyệt", statuses: ["completed"] },
  { id: "running", label: "Đang làm", statuses: ["running"] },
  { id: "failed", label: "Cần xử lý", statuses: ["failed", "paused_budget"] },
  { id: "rejected", label: "Từ chối", statuses: ["rejected"] },
];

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
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  if (!accounts.data?.length) return null;
  const all = accounts.data;
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function publish() {
    const names = all.filter((a) => picked.includes(a.id)).map((a) => a.account_name);
    if (!window.confirm(`Đăng video này lên ${names.join(", ")}?`)) return;
    if (await action.run(() => send(path, "POST", { account_ids: picked }))) {
      setPicked([]);
      setMessage("Đã đưa vào hàng đợi, xem trạng thái ở Lịch nội dung.");
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 border-t border-slate-100 pt-3">
      <legend className="sr-only">Đăng bài</legend>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">Đăng lên tài khoản</span>
        <button type="button" className="text-indigo-600" onClick={() => setPicked(picked.length === all.length ? [] : all.map((a) => a.id))}>
          {picked.length === all.length ? "Bỏ chọn" : "Chọn tất cả"}
        </button>
      </div>
      <div className="grid max-h-44 gap-1 overflow-y-auto sm:grid-cols-2">
        {all.map((a) => (
          <label key={a.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-sm has-checked:border-indigo-400 has-checked:bg-indigo-50">
            <input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />
            <span className="truncate">{a.account_name}</span>
          </label>
        ))}
      </div>
      <button type="button" disabled={action.busy || !picked.length} className={primary} onClick={publish}>
        {picked.length ? `Đăng lên ${picked.length} tài khoản` : "Chọn tài khoản để đăng"}
      </button>
      <p className="text-sm text-slate-500">{message}</p>
      <ErrorText>{action.error}</ErrorText>
    </fieldset>
  );
}

function Detail({ item, base, reload, onDecide }: { item: Content; base: string; reload: () => void; onDecide: () => void }) {
  const action = useAction();
  const [editing, setEditing] = useState<number | null>(null);
  const pending = item.status === "waiting_approval";

  async function decide(approve: boolean) {
    if (!pending || action.busy || (approve && !item.video)) return;
    onDecide();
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
    <article className="flex flex-col gap-3" {...(pending ? swipe : {})}>
      <header>
        <h2 className="font-semibold">{item.topic}</h2>
        <p className="text-sm text-slate-500">
          {statusOf(item.status)[0]} · chi phí ${Number(item.cost_usd).toFixed(3)}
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
      {pending && !item.video && (
        <div className="flex flex-col gap-2 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          <p>Bài này chưa có video nên chưa duyệt được. Tạo lại video, hoặc từ chối để bỏ bài.</p>
          <button
            type="button"
            disabled={action.busy}
            className={secondary}
            onClick={() => action.run(() => send(`${base}/content/${item.id}/retry`, "POST")).then(reload)}
          >
            Tạo lại video
          </button>
        </div>
      )}
      {item.approval_status === "approved" && <Publish base={base} path={`${base}/content/${item.id}/publish`} />}
      {pending && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={action.busy} className={secondary} onClick={() => decide(false)}>❌ Từ chối</button>
          <button type="button" disabled={action.busy || !item.video} className={primary} onClick={() => decide(true)}>✅ Duyệt</button>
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

const when = (at: string) => new Date(at).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Row({ item, active, onClick }: { item: Content; active: boolean; onClick: () => void }) {
  const [label, color] = statusOf(item.status);
  return (
    <button type="button" onClick={onClick} aria-current={active || undefined} className={`flex w-full flex-col gap-1 border-l-4 px-3 py-2.5 text-left transition sm:flex-row sm:items-center sm:gap-3 ${active ? "border-indigo-500 bg-indigo-50" : "border-transparent hover:bg-slate-50"}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.topic}</span>
        <span className="block truncate text-sm text-slate-500">{item.caption ?? item.error ?? "Chưa có caption"}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>
        <span className="text-xs text-slate-400">{when(item.created_at)}</span>
      </span>
    </button>
  );
}

// Màn rộng thì chi tiết nằm cạnh danh sách, màn hẹp thì mở bảng trượt
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

export default function ReviewPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const filters = useFilters();
  const content = useLoad<Content[]>(`${base}/content${filters.query}`, 4000);
  const products = useLoad<{ id: string; name: string }[]>(`${base}/products`);
  const costs = useLoad<{ estimate_per_video_usd: string; simulated: boolean }>(`${base}/costs`);
  const action = useAction();
  const wide = useWide();
  const [tab, setTab] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);

  // Bài chờ duyệt lên đầu, còn lại giữ thứ tự mới nhất trước
  const items = [...(content.data ?? [])].sort((a, b) => Number(b.status === "waiting_approval") - Number(a.status === "waiting_approval"));
  const inTab = (statuses?: string[]) => (statuses ? items.filter((i) => statuses.includes(i.status)) : items);
  const shown = inTab(TABS.find((t) => t.id === tab)?.statuses);
  // Màn rộng: luôn có một bài đang xem, ưu tiên bài chờ duyệt
  const picked = (wide ? shown : items).find((i) => i.id === selected);
  const current = picked ?? (wide ? shown.find((i) => i.status === "waiting_approval") ?? shown[0] : undefined);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const body = { topic: data.topic, product_id: data.product_id || null };
    if (await action.run(() => send(`${base}/content`, "POST", body))) {
      form.reset();
      setSelected(null);
    }
    content.reload();
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Duyệt bài</h1>
      {costs.data?.simulated && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          Chế độ giả lập: video chỉ có nền màu, phụ đề và không có tiếng. <Link href="/costs" className="font-medium underline">Đổi mức dùng AI</Link>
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
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Lọc theo trạng thái">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={tab === t.id} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium ${tab === t.id ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white hover:border-indigo-300"}`}>
            {t.label} <span className="opacity-70">{inTab(t.statuses).length}</span>
          </button>
        ))}
      </div>
      {content.data && shown.length === 0 && (filters.active ? <NoResult /> : <p className="text-slate-500">{items.length ? "Không có bài ở mục này." : "Chưa có nội dung nào."}</p>)}
      {shown.length > 0 && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
          <ul className={`${card} divide-y divide-slate-100 overflow-hidden !p-0`}>
            {shown.map((item) => (
              <li key={item.id}>
                <Row item={item} active={current?.id === item.id} onClick={() => setSelected(item.id)} />
              </li>
            ))}
          </ul>
          {wide && current && (
            <aside className={`${card} sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto`}>
              <Detail key={current.id} item={current} base={base} reload={content.reload} onDecide={() => setSelected(current.id)} />
            </aside>
          )}
        </div>
      )}
      {!wide && current && (
        <Sheet title="Chi tiết bài" onClose={() => setSelected(null)}>
          <Detail key={current.id} item={current} base={base} reload={content.reload} onDecide={() => setSelected(current.id)} />
        </Sheet>
      )}
    </section>
  );
}
