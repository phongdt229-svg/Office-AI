"use client";

import { type FormEvent, useState } from "react";
import { card, ErrorText, primary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { api, changePassword } from "@/lib/api";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Member = { user_id: string; email: string; full_name: string; role: string; invited: boolean };
const ROLES = ["owner", "admin", "editor", "viewer"];

function Password() {
  const action = useAction();
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const ok = await action.run(() => changePassword(body));
    if (ok) form.reset();
    setDone(ok);
  }

  return (
    <form onSubmit={submit} onChange={() => setDone(false)} className={`${card} flex flex-col gap-2`}>
      <h2 className="font-semibold">Đổi mật khẩu</h2>
      <label className="text-sm">Mật khẩu hiện tại
        <input name="current_password" type="password" autoComplete="current-password" required className="field" />
      </label>
      <label className="text-sm">Mật khẩu mới (ít nhất 8 ký tự)
        <input name="new_password" type="password" autoComplete="new-password" minLength={8} required className="field" />
      </label>
      <ErrorText>{action.error}</ErrorText>
      {done && <p className="text-sm text-green-700">Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.</p>}
      <button disabled={action.busy} className={primary}>Đổi mật khẩu</button>
    </form>
  );
}

function Members({ base }: { base: string }) {
  const members = useLoad<Member[]>(`${base}/members`);
  const action = useAction();
  const filters = useFilters();
  const shown = members.data?.filter((m) => filters.match(m.full_name, m.email, m.role));

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const body = { ...data, full_name: data.full_name || null, password: data.password || null };
    if (await action.run(() => api(`${base}/members`, { method: "POST", body: JSON.stringify(body) }))) {
      form.reset();
      members.reload();
    }
  }

  async function change(path: string, method: string, body?: object) {
    await action.run(() => send(path, method, body));
    members.reload();
  }

  return (
    <div className={`${card} flex flex-col gap-2`}>
      <h2 className="font-semibold">Thành viên</h2>
      <ErrorText>{members.error || action.error}</ErrorText>
      <FilterBar filters={filters} placeholder="Tìm tên, email, vai trò" dates={false} />
      {filters.active && shown?.length === 0 && <NoResult />}
      {shown?.map((m) => (
        <div key={m.user_id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-2 text-sm">
          <p className="flex-1">
            {m.full_name} <span className="text-slate-500">{m.email}</span>
            {m.invited && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Chờ đồng ý</span>}
          </p>
          <select aria-label={`Vai trò của ${m.email}`} value={m.role} onChange={(e) => change(`${base}/members/${m.user_id}`, "PUT", { role: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1">
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <button type="button" className="text-red-600" onClick={() => window.confirm(`Gỡ ${m.email} khỏi workspace?`) && change(`${base}/members/${m.user_id}`, "DELETE")}>Gỡ</button>
        </div>
      ))}
      <form onSubmit={add} className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
        <input name="email" type="email" placeholder="Email" autoComplete="off" required className="field" />
        <select name="role" defaultValue="editor" aria-label="Vai trò" className="field">
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
        <input name="full_name" placeholder="Họ tên (nếu chưa có tài khoản)" autoComplete="off" className="field" />
        <input name="password" type="password" placeholder="Mật khẩu tạm (nếu chưa có)" autoComplete="new-password" minLength={8} className="field" />
        <button disabled={action.busy} className={`${primary} sm:col-span-2`}>Thêm thành viên</button>
      </form>
    </div>
  );
}

export default function AccountPage() {
  const me = useMe();
  const current = me.workspaces[0];
  const manage = current.role === "owner" || current.role === "admin";

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Tài khoản</h1>
      <p className="text-slate-500">{me.full_name} · {me.email}</p>
      {me.workspaces.length > 1 && (
        <label className="max-w-md text-sm">Workspace đang làm việc
          <select
            className="field"
            value={current.id}
            onChange={(e) => {
              localStorage.setItem("workspace", e.target.value);
              window.location.reload();
            }}
          >
            {me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.role})</option>)}
          </select>
        </label>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Password />
        {manage && <Members base={`/workspaces/${current.id}`} />}
      </div>
    </section>
  );
}
