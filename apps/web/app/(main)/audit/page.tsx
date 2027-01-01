"use client";

import { card, ErrorText } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { ACTION_LABELS } from "@/lib/labels";
import { useMe } from "../layout";

export default function AuditPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const filters = useFilters();
  // Ngày lọc ở máy chủ; chữ lọc tại đây để tìm được theo nhãn tiếng Việt
  const range = new URLSearchParams(filters.query);
  range.delete("q");
  const logs = useLoad<{ action: string; user: string | null; at: string }[]>(`${base}/audit-logs?${range}`);
  const shown = logs.data?.filter((log) => filters.match(ACTION_LABELS[log.action], log.action, log.user ?? "Hệ thống"));
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold">Nhật ký</h1>
      <ErrorText>{logs.error}</ErrorText>
      <FilterBar filters={filters} placeholder="Tìm thao tác, người làm" />
      {filters.active && shown?.length === 0 && <NoResult />}
      {shown?.map((log, i) => (
        <div key={i} className={`${card} text-sm lg:flex lg:justify-between`}>
          <p className="font-medium">{ACTION_LABELS[log.action] ?? log.action}</p>
          <p className="text-slate-500">{log.user ?? "Hệ thống"} · {new Date(log.at).toLocaleString("vi-VN")}</p>
        </div>
      ))}
    </section>
  );
}
