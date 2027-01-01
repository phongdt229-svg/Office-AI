"use client";

import type { FormEvent } from "react";
import { card, ErrorText, primary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { useMe } from "../layout";

type Costs = {
  today_usd: string;
  month_usd: string;
  daily_limit_usd: string;
  monthly_limit_usd: string;
  by_agent: { agent: string; department: string; cost_usd: string }[];
  tips: string[];
  ai_mode: string;
  has_gemini: boolean;
};

// [mã, tên, giải thích]
const AI_MODES = [
  ["fake", "Giả lập", "Không gọi Gemini, không tốn tiền. Kịch bản mẫu, video nền màu không tiếng."],
  ["script", "Tiết kiệm", "Gemini viết kịch bản thật; giọng đọc và hình vẫn giả lập."],
  ["full", "Đầy đủ", "Gemini làm kịch bản, giọng đọc và hình. Tốn tiền nhất."],
];

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const percent = limit > 0 ? Math.min((used / limit) * 100, 100) : 100;
  return (
    <div className={card}>
      <p className="flex justify-between text-sm">
        <span>{label}</span>
        <span>${used.toFixed(3)} / ${limit.toFixed(2)}</span>
      </p>
      <div className="mt-2 h-2 rounded-full bg-slate-200">
        <div className={`h-2 rounded-full ${percent > 80 ? "bg-red-600" : "bg-indigo-600"}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export default function CostsPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const costs = useLoad<Costs>(`${base}/costs`);
  const action = useAction();
  const data = costs.data;
  const max = Math.max(...(data?.by_agent.map((a) => Number(a.cost_usd)) ?? []), 0.000001);

  const departments = new Map<string, number>();
  for (const row of data?.by_agent ?? []) {
    const name = row.department || "Không thuộc phòng ban";
    departments.set(name, (departments.get(name) ?? 0) + Number(row.cost_usd));
  }
  const departmentMax = Math.max(...departments.values(), 0.000001);
  const nearLimit =
    data &&
    (Number(data.today_usd) >= Number(data.daily_limit_usd) * 0.8 ||
      Number(data.month_usd) >= Number(data.monthly_limit_usd) * 0.8);

  async function setMode(ai_mode: string) {
    if (await action.run(() => send(`${base}/ai-mode`, "PUT", { ai_mode }))) costs.reload();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (await action.run(() => send(`${base}/budget`, "PUT", body))) costs.reload();
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Chi phí</h1>
      <ErrorText>{costs.error}</ErrorText>
      {nearLimit && <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm text-red-800">Đã dùng từ 80% hạn mức trở lên. Vượt hạn mức, việc tạo video sẽ tạm dừng.</p>}
      {data && (
        <fieldset className={`${card} flex flex-col gap-2`} disabled={action.busy}>
          <legend className="sr-only">Mức dùng AI</legend>
          <h2 className="font-semibold">Mức dùng AI khi tạo video</h2>
          {!data.has_gemini && <p className="text-sm text-amber-700">Máy chủ chưa có GEMINI_API_KEY (hoặc đang bật AI_SIMULATE) nên mức nào cũng giả lập.</p>}
          <div className="grid gap-2 lg:grid-cols-3">
            {AI_MODES.map(([id, name, detail]) => (
              <label key={id} className="flex cursor-pointer gap-2 rounded-xl border border-slate-200 p-3 has-checked:border-indigo-500 has-checked:bg-indigo-50">
                <input type="radio" name="ai_mode" checked={data.ai_mode === id} onChange={() => setMode(id)} />
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="block text-sm text-slate-500">{detail}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {data?.tips.map((tip) => <p key={tip} className="rounded-xl bg-amber-100 p-3 text-sm text-amber-900">💡 {tip}</p>)}
      {data && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Meter label="Hôm nay" used={Number(data.today_usd)} limit={Number(data.daily_limit_usd)} />
          <Meter label="Tháng này" used={Number(data.month_usd)} limit={Number(data.monthly_limit_usd)} />
          <div className={card}>
            <h2 className="mb-2 font-semibold">Theo nhân viên (tháng này)</h2>
            {data.by_agent.length === 0 && <p className="text-sm text-slate-500">Chưa phát sinh chi phí.</p>}
            {data.by_agent.map((row) => (
              <div key={row.agent + row.department} className="mb-2">
                <p className="flex justify-between text-sm">
                  <span>{row.agent} {row.department && `· ${row.department}`}</span>
                  <span>${Number(row.cost_usd).toFixed(3)}</span>
                </p>
                <div className="h-2 rounded-full bg-indigo-600" style={{ width: `${(Number(row.cost_usd) / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className={card}>
            <h2 className="mb-2 font-semibold">Theo phòng ban (tháng này)</h2>
            {departments.size === 0 && <p className="text-sm text-slate-500">Chưa phát sinh chi phí.</p>}
            {[...departments].map(([name, cost]) => (
              <div key={name} className="mb-2">
                <p className="flex justify-between text-sm"><span>{name}</span><span>${cost.toFixed(3)}</span></p>
                <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${(cost / departmentMax) * 100}%` }} />
              </div>
            ))}
          </div>
          <form onSubmit={save} className={`${card} flex flex-col gap-2`}>
            <h2 className="font-semibold">Hạn mức (USD)</h2>
            <label className="text-sm">Mỗi ngày
              <input name="daily_limit_usd" type="number" step="0.01" min="0" required defaultValue={data.daily_limit_usd} className="field" />
            </label>
            <label className="text-sm">Mỗi tháng
              <input name="monthly_limit_usd" type="number" step="0.01" min="0" required defaultValue={data.monthly_limit_usd} className="field" />
            </label>
            <ErrorText>{action.error}</ErrorText>
            <button disabled={action.busy} className={primary}>Lưu hạn mức</button>
          </form>
        </div>
      )}
    </section>
  );
}
