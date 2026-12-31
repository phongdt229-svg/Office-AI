"use client";

import { card, ErrorText } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { useMe } from "../layout";

export default function AuditPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const logs = useLoad<{ action: string; user: string | null; at: string }[]>(`${base}/audit-logs`);
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold">Nhật ký</h1>
      <ErrorText>{logs.error}</ErrorText>
      {logs.data?.map((log, i) => (
        <div key={i} className={`${card} text-sm lg:flex lg:justify-between`}>
          <p className="font-medium">{log.action}</p>
          <p className="text-slate-500">{log.user ?? "Hệ thống"} · {new Date(log.at).toLocaleString("vi-VN")}</p>
        </div>
      ))}
    </section>
  );
}
