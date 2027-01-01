"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { card, primary, secondary } from "@/components/ui";
import { allows, type Step, STEPS } from "@/lib/guide";
import { useLoad } from "@/lib/hooks";

const START = "tour:start";
export const startTour = () => window.dispatchEvent(new Event(START));

function Done({ base, check }: { base: string; check: NonNullable<Step["check"]> }) {
  const { data } = useLoad<unknown>(`${base}${check.path}`, 5000);
  if (data === undefined || !check.done(data)) return null;
  return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">✓ Đã làm</span>;
}

// Khung hướng dẫn nằm đầu mỗi trang, không che thao tác
export function Tour({ userId, workspaceId, role }: { userId: string; workspaceId: string; role: string }) {
  const key = `tour:${userId}`;
  const [at, setAt] = useState<number | null>(null);
  const pathname = usePathname();
  const steps = STEPS.filter((s) => allows(role, s.role));

  useEffect(() => {
    const saved = localStorage.getItem(key);
    setAt(saved === "off" ? null : Number(saved) || 0);
    const start = () => {
      localStorage.setItem(key, "0");
      setAt(0);
    };
    window.addEventListener(START, start);
    return () => window.removeEventListener(START, start);
  }, [key]);

  if (at === null) return null;
  const index = Math.min(at, steps.length - 1);
  const step = steps[index];
  const last = index === steps.length - 1;

  function go(next: number | null) {
    localStorage.setItem(key, next === null ? "off" : String(next));
    setAt(next);
  }

  return (
    <aside aria-label="Hướng dẫn từng bước" className={`${card} mb-4 flex flex-col gap-2 border-indigo-200`}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold uppercase tracking-wider text-indigo-600">
          Bước {index + 1}/{steps.length}
        </span>
        <button type="button" onClick={() => go(null)} className="text-slate-500 hover:text-slate-800">
          Tắt hướng dẫn
        </button>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100">
        <div className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
      </div>
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {step.title}
        {step.check && <Done key={`${step.id}${pathname}`} base={`/workspaces/${workspaceId}`} check={step.check} />}
      </p>
      <p className="text-sm text-slate-600">{step.body}</p>
      <ul className="list-disc pl-5 text-sm text-slate-600">
        {step.tips.map((tip) => <li key={tip}>{tip}</li>)}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {step.href && step.href !== pathname && (
          <Link href={step.href} className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 font-medium text-indigo-700">
            Mở trang này
          </Link>
        )}
        <span className="flex-1" />
        {index > 0 && <button type="button" onClick={() => go(index - 1)} className={`${secondary} !py-2`}>Trước</button>}
        <button type="button" onClick={() => go(last ? null : index + 1)} className={`${primary} !py-2`}>
          {last ? "Hoàn tất" : "Tiếp theo"}
        </button>
      </div>
    </aside>
  );
}
