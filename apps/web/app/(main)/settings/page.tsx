"use client";

import { type FormEvent, useState } from "react";
import { card, ErrorText, primary, secondary } from "@/components/ui";
import { api } from "@/lib/api";
import { send, useAction, useLoad } from "@/lib/hooks";
import { useMe } from "../layout";

type Schedule = { id: string; cron_expression: string; input_mode: string; next_run_at: string | null };
type Account = { id: string; platform: string; account_name: string };

export default function SettingsPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const schedules = useLoad<Schedule[]>(`${base}/schedules`);
  const accounts = useLoad<Account[]>(`${base}/social-accounts`);
  const action = useAction();
  const [telegramUrl, setTelegramUrl] = useState("");

  async function addSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const [hour, minute] = data.time.split(":").map(Number);
    const body = {
      cron_expression: `${minute} ${hour} * * *`,
      input_mode: data.keywords.trim() ? "keyword" : "auto",
      default_keywords: data.keywords,
    };
    if (await action.run(() => send(`${base}/schedules`, "POST", body))) schedules.reload();
  }

  async function addAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (await action.run(() => send(`${base}/social-accounts`, "POST", body))) {
      form.reset();
      accounts.reload();
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Tự động hoá và kết nối</h1>
      <ErrorText>{action.error}</ErrorText>

      <div className="grid items-start gap-4 lg:grid-cols-3">
      <div className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Lịch tạo video hằng ngày</h2>
        {schedules.data?.map((s) => (
          <p key={s.id} className="flex justify-between text-sm">
            <span>Lần tới: {s.next_run_at && new Date(s.next_run_at).toLocaleString("vi-VN")}</span>
            <button type="button" className="text-red-600" onClick={() => action.run(() => send(`${base}/schedules/${s.id}`, "DELETE")).then(schedules.reload)}>Xoá</button>
          </p>
        ))}
        <form onSubmit={addSchedule} className="flex flex-col gap-2">
          <input name="time" type="time" defaultValue="07:00" required className="field" />
          <textarea name="keywords" placeholder="Từ khoá, mỗi dòng một chủ đề (để trống: AI tự đề xuất)" className="field" />
          <button disabled={action.busy} className={primary}>Thêm lịch</button>
        </form>
      </div>

      <div className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Kênh đăng bài</h2>
        {accounts.data?.map((a) => (
          <p key={a.id} className="flex justify-between text-sm">
            <span>{a.platform} · {a.account_name}</span>
            <button type="button" className="text-red-600" onClick={() => action.run(() => send(`${base}/social-accounts/${a.id}`, "DELETE")).then(accounts.reload)}>Ngắt</button>
          </p>
        ))}
        <form onSubmit={addAccount} className="flex flex-col gap-2">
          <select name="platform" className="field">
            <option value="facebook">Facebook Page</option>
            <option value="tiktok">TikTok</option>
          </select>
          <input name="account_name" placeholder="Tên hiển thị" autoComplete="off" required className="field" />
          <input name="external_id" placeholder="Page ID hoặc Open ID" required className="field" />
          <input name="access_token" type="password" placeholder="Access token" autoComplete="new-password" required className="field" />
          <button disabled={action.busy} className={primary}>Kết nối</button>
        </form>
      </div>

      <div className={`${card} flex flex-col gap-2`}>
        <h2 className="font-semibold">Telegram</h2>
        <button
          type="button"
          className={secondary}
          onClick={() => action.run(async () => setTelegramUrl((await api<{ url: string }>(`${base}/telegram/link`, { method: "POST" })).url))}
        >
          Tạo liên kết nhận thông báo
        </button>
        {telegramUrl && <a href={telegramUrl} target="_blank" rel="noreferrer" className="text-indigo-600">Mở Telegram và bấm Start</a>}
      </div>
      </div>
    </section>
  );
}
