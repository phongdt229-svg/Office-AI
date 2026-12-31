"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { card, ErrorText, primary, secondary, Sheet } from "@/components/ui";
import { useLoad } from "@/lib/hooks";
import { useMe } from "../layout";
import { type Agent, useOffice } from "./use-office";

// Chỉ tải thư viện 3D khi bật chế độ 3D (tiết kiệm data)
const Scene = dynamic(() => import("./scene"), { ssr: false, loading: () => <p>Đang tải văn phòng...</p> });

type Department = { id: string; name: string; color_theme: string };
export type OfficeAgent = Agent & { color: string; department: string };

const STATUS: Record<string, string> = {
  idle: "Đang rảnh",
  working: "Đang làm việc",
  waiting_approval: "Chờ duyệt",
  budget_paused: "Tạm dừng vì ngân sách",
  error: "Gặp lỗi",
};

export default function OfficePage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const departments = useLoad<Department[]>(`${base}/departments`);
  const { agents, handoffs, error } = useOffice(base);
  const [is3d, set3d] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => set3d(localStorage.getItem("office-3d") === "1"), []);
  function toggle() {
    localStorage.setItem("office-3d", is3d ? "0" : "1");
    set3d(!is3d);
  }

  const list: OfficeAgent[] = (agents ?? []).map((a) => {
    const department = departments.data?.find((d) => d.id === a.department_id);
    return { ...a, color: department?.color_theme ?? "#3B82F6", department: department?.name ?? "" };
  });
  const current = list.find((a) => a.id === selected);
  const nameOf = (id: string) => list.find((a) => a.id === id)?.name ?? "?";

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Văn phòng</h1>
        <button type="button" onClick={toggle} className={secondary}>{is3d ? "Xem 2D" : "Xem 3D"}</button>
      </div>
      <ErrorText>{error}</ErrorText>
      <div aria-live="polite" className="flex flex-wrap gap-2 empty:hidden">
        {handoffs.map((h) => (
          <p key={h.id} className="rounded-full bg-sky-100 px-3 py-1 text-sm text-sky-900">
            📨 {nameOf(h.from)} chuyển việc cho {nameOf(h.to)}
          </p>
        ))}
      </div>
      {agents?.length === 0 && <p className="text-slate-500">Chưa có nhân viên. Thêm ở tab Nhân sự.</p>}
      {is3d ? (
        <Scene agents={list} handoffs={handoffs} onSelect={(a) => setSelected(a.id)} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {list.map((a) => (
          <button key={a.id} type="button" onClick={() => setSelected(a.id)} className={`${card} text-left ${handoffs.some((h) => h.to === a.id) ? "ring-2 ring-sky-400" : ""}`}>
            <p className="font-semibold" style={{ color: a.color }}>{a.name} <span className="text-sm text-slate-500">· {a.department}</span></p>
            <p className="text-sm text-slate-500">{a.status === "working" ? a.current_action : STATUS[a.status]}</p>
          </button>
        ))}
        </div>
      )}
      {current && (
        <Sheet title={current.name} onClose={() => setSelected(null)}>
          <p>{current.role_title} · {current.department}</p>
          <p className="text-slate-500">{STATUS[current.status]}</p>
          {current.status === "waiting_approval" && <Link href="/review" className={`${primary} text-center`}>Mở bảng duyệt bài</Link>}
          {current.status === "budget_paused" && <Link href="/costs" className={`${primary} text-center`}>Xem ngân sách</Link>}
        </Sheet>
      )}
    </section>
  );
}
