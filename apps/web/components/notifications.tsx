"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui";
import { send, useLoad } from "@/lib/hooks";

type Notice = { id: string; message: string; content_id: string | null; created_at: string; unread: boolean };

export function Notifications({ base }: { base: string }) {
  const { data, reload } = useLoad<{ unread: number; items: Notice[] }>(`${base}/notifications`, 10000);
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState("unsupported");
  const latest = useRef<string | null>(null);

  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
  }, []);

  // Có tin mới thì hiện thêm thông báo của trình duyệt (khi trang đang mở)
  useEffect(() => {
    if (!data) return;
    const first = data.items[0];
    if (latest.current !== null && first?.unread && first.id !== latest.current && permission === "granted") {
      try {
        new Notification("AI Marketing Office", { body: first.message, icon: "/logo-mark.png", tag: first.id });
      } catch {
        // Chrome trên Android không cho tạo thông báo kiểu này
      }
    }
    latest.current = first?.id ?? "";
  }, [data, permission]);

  async function close() {
    setOpen(false);
    if (data?.unread) {
      await send(`${base}/notifications/read`, "POST");
      reload();
    }
  }

  const unread = data?.unread ?? 0;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Thông báo, ${unread} chưa đọc`}
        className="fixed right-3 top-3 z-10 grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-lg shadow-md lg:bottom-3 lg:left-[11.75rem] lg:right-auto lg:top-auto lg:size-9 lg:border-white/10 lg:bg-white/10"
      >
        🔔
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-xs font-bold leading-5 text-white">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <Sheet title="Thông báo" onClose={close}>
          {permission === "default" && (
            <button type="button" className="self-start text-sm text-indigo-600" onClick={() => Notification.requestPermission().then(setPermission)}>
              Bật thông báo của trình duyệt
            </button>
          )}
          {permission === "denied" && <p className="text-sm text-slate-500">Trình duyệt đang chặn thông báo. Mở lại trong cài đặt của trang.</p>}
          {data?.items.length === 0 && <p className="text-slate-500">Chưa có thông báo nào.</p>}
          {data?.items.map((n) => (
            <div key={n.id} className={`rounded-xl border p-3 text-sm ${n.unread ? "border-indigo-200 bg-indigo-50" : "border-slate-100"}`}>
              <p>{n.message}</p>
              <p className="flex justify-between text-xs text-slate-400">
                {new Date(n.created_at).toLocaleString("vi-VN")}
                {n.content_id && <Link href="/review" onClick={close} className="font-medium text-indigo-600">Mở duyệt bài</Link>}
              </p>
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}
