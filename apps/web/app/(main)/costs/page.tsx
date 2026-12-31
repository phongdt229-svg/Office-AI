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
};

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const percent = limit > 0 ? Math.min((used / limit) * 100, 100) : 100;
  return (
    <div className={card}>
      <p className="flex justify-between text-sm">
        <span>{label}</span>
        <span>${used.toFixed(3)} / ${limit.toFixed(2)}</span>
      </p>
      <div className="mt-2 h-2 rounded-full bg-slate-200">
        <div className={`h-2 rounded-full ${percent > 80 ? "bg-red-600" : "bg-blue-700"}`} style={{ width: `${percent}%` }} />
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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (await action.run(() => send(`${base}/budget`, "PUT", body))) costs.reload();
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Chi phí</h1>
      <ErrorText>{costs.error}</ErrorText>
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
                <div className="h-2 rounded-full bg-blue-700" style={{ width: `${(Number(row.cost_usd) / max) * 100}%` }} />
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
