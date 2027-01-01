"use client";

import { useState } from "react";
import { card, ErrorText, secondary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Entry = {
  id: string;
  topic: string;
  at: string;
  planned: boolean;
  approval_status: string;
  publications: { platform: string; status: string }[];
};

// Tuần bắt đầu thứ Hai
function range(view: "week" | "month", offset: number) {
  const now = new Date();
  if (view === "month") {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return [start, new Date(start.getFullYear(), start.getMonth() + 1, 1)];
  }
  const monday = now.getDate() - ((now.getDay() + 6) % 7) + offset * 7;
  const start = new Date(now.getFullYear(), now.getMonth(), monday);
  return [start, new Date(now.getFullYear(), now.getMonth(), monday + 7)];
}

export default function CalendarPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const [view, setView] = useState<"week" | "month">("week");
  const [offset, setOffset] = useState(0);
  const [start, end] = range(view, offset);
  const entries = useLoad<Entry[]>(`${base}/calendar?start=${start.toISOString()}&end=${end.toISOString()}`);
  const action = useAction();
  const filters = useFilters();

  const days: Date[] = [];
  for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) days.push(new Date(d));

  async function plan(id: string, value: string) {
    const body = { scheduled_publish_at: value ? new Date(value).toISOString() : null };
    if (await action.run(() => send(`${base}/content/${id}/plan`, "PUT", body))) entries.reload();
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Lịch nội dung</h1>
      <div className="flex gap-2">
        <button type="button" className={secondary} onClick={() => setOffset(offset - 1)}>‹</button>
        <button type="button" className={`${secondary} flex-1`} onClick={() => { setView(view === "week" ? "month" : "week"); setOffset(0); }}>
          {view === "week" ? "Theo tuần" : "Theo tháng"} · {start.toLocaleDateString("vi-VN")}
        </button>
        <button type="button" className={secondary} onClick={() => setOffset(offset + 1)}>›</button>
      </div>
      <FilterBar filters={filters} placeholder="Tìm bài theo chủ đề" dates={false} />
      <ErrorText>{entries.error || action.error}</ErrorText>
      <div className="grid items-stretch gap-2 lg:grid-cols-7">
      {view === "month" && Array.from({ length: (start.getDay() + 6) % 7 }, (_, i) => <div key={i} className="hidden lg:block" />)}
      {days.map((day) => {
        const items = entries.data?.filter((e) => new Date(e.at).toDateString() === day.toDateString() && filters.match(e.topic)) ?? [];
        return (
          <div key={day.toISOString()} className={`${card} min-h-32 min-w-0`}>
            <p className="text-sm font-semibold">{day.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" })}</p>
            {items.length === 0 && <p className="text-sm text-slate-400">Trống bài</p>}
            {items.map((e) => (
              <div key={e.id} className="mt-2 border-t border-slate-100 pt-2 text-sm">
                <p>{e.topic}</p>
                <p className="text-slate-500">
                  {e.publications.map((p) => `${p.platform}: ${p.status}`).join(", ") || (e.approval_status === "approved" ? "Đã duyệt" : "Chưa duyệt")}
                </p>
                <label className="text-slate-500">
                  {e.planned ? "Hẹn ngày" : "Đặt ngày đăng"}{" "}
                  <input type="datetime-local" className="w-full" onChange={(ev) => plan(e.id, ev.target.value)} />
                </label>
              </div>
            ))}
          </div>
        );
      })}
      </div>
    </section>
  );
}
