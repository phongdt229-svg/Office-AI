"use client";

import type { FormEvent } from "react";
import { card, ErrorText, primary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Row = { id: string; topic: string; cost: string; views: number; likes: number; comments: number; shares: number; cost_per_1000_views: string | null; created_at: string };

export default function AnalyticsPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const rows = useLoad<Row[]>(`${base}/analytics`);
  const action = useAction();
  const filters = useFilters();
  const shown = rows.data?.filter((row) => filters.match(row.topic) && filters.inRange(row.created_at));

  async function save(id: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (await action.run(() => send(`${base}/content/${id}/metrics`, "PUT", body))) rows.reload();
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Hiệu quả</h1>
      <p className="text-sm text-slate-500">Số liệu hiện nhập tay. Video nhiều view nhất trong 7 ngày được dùng để viết kịch bản mới.</p>
      <ErrorText>{rows.error || action.error}</ErrorText>
      <FilterBar filters={filters} placeholder="Tìm video" />
      {filters.active && shown?.length === 0 && <NoResult />}
      {rows.data?.length === 0 && <p className="text-slate-500">Chưa có video đã duyệt.</p>}
      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
      {shown?.map((row) => (
        <div key={row.id} className={card}>
          <p className="font-semibold">{row.topic}</p>
          <p className="text-sm text-slate-500">
            {row.views} view · {row.likes} like · chi phí ${Number(row.cost).toFixed(3)}
            {row.cost_per_1000_views && ` · $${Number(row.cost_per_1000_views).toFixed(3)}/1000 view`}
          </p>
          <details>
            <summary className="cursor-pointer text-sm text-indigo-600">Cập nhật số liệu</summary>
            <form onSubmit={(e) => save(row.id, e)} className="mt-2 grid grid-cols-2 gap-2">
              <select name="platform" className="field col-span-2">
                <option value="tiktok">TikTok</option>
                <option value="facebook">Facebook</option>
              </select>
              {(["views", "likes", "comments", "shares"] as const).map((key) => (
                <input key={key} name={key} type="number" min="0" placeholder={key} className="field" />
              )) }
              <button disabled={action.busy} className={`${primary} col-span-2`}>Lưu</button>
            </form>
          </details>
        </div>
      ))}
      </div>
    </section>
  );
}
