"use client";

import type { FormEvent } from "react";
import { card, ErrorText, primary, secondary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Comment = { id: string; author_name: string | null; comment_text: string; intent_category: string; ai_reply_text: string | null; action_taken: string | null };

const CATEGORY: Record<string, string> = { price_inquiry: "Hỏi giá", praise: "Khen", complaint: "Khiếu nại", spam: "Spam", other: "Khác" };
const ACTIONS = { replied: "Đã trả lời", hidden: "Đã ẩn", escalated_human: "Tự xử lý", ignored: "Bỏ qua" };

export default function CommunityPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const filters = useFilters();
  const comments = useLoad<Comment[]>(`${base}/comments${filters.query}`);
  const content = useLoad<{ id: string; topic: string }[]>(`${base}/content`);
  const action = useAction();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = { ...Object.fromEntries(new FormData(form)), external_comment_id: crypto.randomUUID?.() ?? `manual-${Date.now()}` };
    if (await action.run(() => send(`${base}/comments`, "POST", body))) {
      form.reset();
      comments.reload();
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Bình luận</h1>
      <p className="text-sm text-slate-500">
        Chế độ chỉ gợi ý: hệ thống không tự trả lời hay ẩn trên mạng xã hội. Dán bình luận vào đây để phân loại và soạn câu trả lời.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-[24rem_1fr]">
      <form onSubmit={add} className={`${card} flex flex-col gap-2`}>
        <select name="content_id" required className="field">
          {content.data?.map((c) => <option key={c.id} value={c.id}>{c.topic}</option>)}
        </select>
        <select name="platform" className="field">
          <option value="facebook">Facebook</option>
          <option value="tiktok">TikTok</option>
        </select>
        <textarea name="comment_text" placeholder="Nội dung bình luận" required maxLength={2000} className="field" />
        <ErrorText>{action.error}</ErrorText>
        <button disabled={action.busy} className={primary}>Phân tích</button>
      </form>
      <div className="flex flex-col gap-3">
      <FilterBar filters={filters} placeholder="Tìm bình luận, người gửi, video" />
      {filters.active && comments.data?.length === 0 && <NoResult />}
      {comments.data?.map((c) => (
        <div key={c.id} className={card}>
          <p className="text-xs font-semibold text-slate-500">{CATEGORY[c.intent_category]}</p>
          <p>{c.comment_text}</p>
          {c.ai_reply_text && <p className="mt-1 rounded-lg bg-indigo-50 p-2 text-sm">{c.ai_reply_text}</p>}
          {c.action_taken ? (
            <p className="text-sm text-green-700">{ACTIONS[c.action_taken as keyof typeof ACTIONS]}</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(ACTIONS).map(([key, label]) => (
                <button key={key} type="button" className={`${secondary} !py-1 text-sm`} onClick={() => action.run(() => send(`${base}/comments/${c.id}/action`, "POST", { action: key })).then(comments.reload)}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      </div>
      </div>
    </section>
  );
}
