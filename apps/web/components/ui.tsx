"use client";

import type { ReactNode } from "react";

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-slate-950/50 backdrop-blur-sm lg:items-stretch lg:justify-end" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex max-h-[85dvh] w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-t-2xl bg-white p-4 pb-8 lg:mx-0 lg:max-h-none lg:max-w-lg lg:rounded-none lg:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="p-2 text-slate-500">
            Đóng
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorText({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="text-sm text-red-600">
      {children}
    </p>
  ) : null;
}

export const primary =
  "rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60";
export const secondary =
  "rounded-xl border border-slate-200 bg-white px-4 py-3 font-medium shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50 active:scale-[0.98] disabled:opacity-60";
export const card = "rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.10)]";
