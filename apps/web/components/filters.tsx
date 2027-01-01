"use client";

import { useEffect, useState } from "react";

// Bỏ dấu để gõ "ao thun" vẫn ra "Áo thun"
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export function useFilters() {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [settled, setSettled] = useState("");
  // Chờ ngừng gõ rồi mới gọi máy chủ
  useEffect(() => {
    const timer = setTimeout(() => setSettled(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  // Ngày chọn theo giờ máy người dùng, tính trọn ngày "đến"
  const since = from ? new Date(`${from}T00:00`) : null;
  const until = to ? new Date(`${to}T00:00`) : null;
  until?.setDate(until.getDate() + 1);

  const params = new URLSearchParams();
  if (settled) params.set("q", settled);
  if (since) params.set("since", since.toISOString());
  if (until) params.set("until", until.toISOString());

  return {
    q, setQ, from, setFrom, to, setTo,
    active: Boolean(q || from || to),
    query: params.size ? `?${params}` : "",
    clear: () => { setQ(""); setFrom(""); setTo(""); },
    // Lọc tại trình duyệt, cho những danh sách đã tải đủ
    match: (...texts: (string | null | undefined)[]) => plain(texts.join(" ")).includes(plain(q.trim())),
    inRange: (at: string) => (!since || new Date(at) >= since) && (!until || new Date(at) < until),
  };
}

type Filters = ReturnType<typeof useFilters>;

export function FilterBar({ filters: f, placeholder, dates = true }: { filters: Filters; placeholder: string; dates?: boolean }) {
  return (
    <div role="search" className="flex flex-wrap items-end gap-2">
      <input type="search" value={f.q} onChange={(e) => f.setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={100} className="field !w-full !py-2.5 sm:!w-72" />
      {dates && (
        <>
          <label className="flex flex-1 items-center gap-2 text-sm text-slate-500 sm:flex-none">
            Từ
            <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => f.setFrom(e.target.value)} className="field !py-2 text-sm" />
          </label>
          <label className="flex flex-1 items-center gap-2 text-sm text-slate-500 sm:flex-none">
            Đến
            <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => f.setTo(e.target.value)} className="field !py-2 text-sm" />
          </label>
        </>
      )}
      {f.active && (
        <button type="button" onClick={f.clear} className="rounded-xl px-3 py-2.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50">
          Xoá lọc
        </button>
      )}
    </div>
  );
}

export const NoResult = () => <p className="text-slate-500">Không có kết quả phù hợp.</p>;
