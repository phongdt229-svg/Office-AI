"use client";

import { type ReactNode, useEffect, useState } from "react";

// Hỏi máy chủ định kỳ: bật bảo trì thì thay cả trang, tắt thì tự vào lại
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const check = () =>
      fetch("/api/health", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => setMessage(data.maintenance ? data.message : null))
        .catch(() => {}); // mất mạng thì giữ nguyên trạng thái đang hiển thị
    check();
    const timer = setInterval(check, 20_000);
    return () => clearInterval(timer);
  }, []);

  if (message === null) return children;
  return (
    <main className="grid min-h-dvh place-items-center bg-[#0d1324] p-6 text-center text-white">
      <div className="flex max-w-md flex-col items-center gap-4">
        <img src="/logo-mark.png" alt="" width={88} height={88} className="rounded-2xl ring-1 ring-white/10" />
        <h1 className="text-2xl font-bold">🛠️ Đang bảo trì</h1>
        <p role="status" className="text-slate-300">{message}</p>
        <p className="text-sm text-slate-500">Trang sẽ tự mở lại khi xong.</p>
      </div>
    </main>
  );
}
