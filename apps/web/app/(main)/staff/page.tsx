"use client";

import { type FormEvent, useState } from "react";
import { card, ErrorText, primary, secondary, Sheet } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";
import { Playground } from "./playground";

type Department = { id: string; name: string; description: string | null; color_theme: string };
type Agent = {
  id: string;
  department_id: string;
  name: string;
  role_title: string;
  system_prompt: string;
  model_name: string;
  status: string;
  pipeline_role: string | null;
};

const MODEL_LABELS: Record<string, string> = {
  "gemini-3.5-flash-lite": "Nhanh, tiết kiệm",
  "gemini-3.8-flash": "Suy nghĩ kỹ, tốn hơn",
};

const ROLE_LABELS: Record<string, string> = {
  manager: "Quản lý, điều phối",
  writer: "Viết kịch bản",
  media: "Làm hình và giọng đọc",
  editor: "Dựng video",
};

export default function StaffPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const departments = useLoad<Department[]>(`${base}/departments`);
  const agents = useLoad<Agent[]>(`${base}/agents`);
  const models = useLoad<string[]>(`${base}/models`);
  const action = useAction();
  const filters = useFilters();
  // Tên phòng khớp thì hiện cả phòng, không thì chỉ hiện người khớp
  const membersOf = (d: Department) =>
    (agents.data ?? []).filter((a) => a.department_id === d.id && (filters.match(d.name) || filters.match(a.name, a.role_title)));
  const shown = departments.data?.filter((d) => filters.match(d.name) || membersOf(d).length > 0);
  const [editing, setEditing] = useState<Partial<Agent> | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);

  async function saveDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = { ...Object.fromEntries(new FormData(event.currentTarget)), description: department?.description };
    if (await action.run(() => send(`${base}/departments/${department!.id}`, "PUT", body))) {
      setDepartment(null);
      departments.reload();
    }
  }

  async function addDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    if (await action.run(() => send(`${base}/departments`, "POST", body))) {
      form.reset();
      departments.reload();
    }
  }

  async function saveAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const path = editing?.id ? `${base}/agents/${editing.id}` : `${base}/agents`;
    if (await action.run(() => send(path, editing?.id ? "PUT" : "POST", body))) {
      setEditing(null);
      agents.reload();
    }
  }

  async function remove(path: string, question: string) {
    if (!window.confirm(question)) return;
    if (await action.run(() => send(path, "DELETE"))) {
      setEditing(null);
      departments.reload();
      agents.reload();
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Nhân sự</h1>
      <ErrorText>{departments.error || agents.error || (!editing ? action.error : "")}</ErrorText>
      <FilterBar filters={filters} placeholder="Tìm phòng ban, nhân viên, chức danh" dates={false} />
      {filters.active && shown?.length === 0 && <NoResult />}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      {shown?.map((d) => (
        <div key={d.id} className={card}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold" style={{ color: d.color_theme }}>{d.name}</h2>
            <button type="button" className="ml-auto mr-3 text-sm text-indigo-600" onClick={() => setDepartment(d)}>
              Sửa
            </button>
            <button
              type="button"
              className="text-sm text-red-600"
              onClick={() => remove(`${base}/departments/${d.id}`, `Xoá phòng "${d.name}" và toàn bộ nhân sự trong đó?`)}
            >
              Xoá phòng
            </button>
          </div>
          <ul className="my-2 divide-y divide-slate-100">
            {membersOf(d).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setEditing(a)} className="w-full py-3 text-left">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-sm text-slate-500"> · {a.role_title}</span>
                  {a.pipeline_role && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{ROLE_LABELS[a.pipeline_role]}</span>}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="text-indigo-600" onClick={() => setEditing({ department_id: d.id })}>
            + Thêm nhân viên
          </button>
        </div>
      ))}
      </div>
      <form onSubmit={addDepartment} className="flex max-w-xl gap-2">
        <input name="name" placeholder="Tên phòng ban mới" required maxLength={100} className="field" />
        <button disabled={action.busy} className={primary}>Thêm</button>
      </form>

      {department && (
        <Sheet title="Sửa phòng ban" onClose={() => setDepartment(null)}>
          <form onSubmit={saveDepartment} className="flex flex-col gap-3">
            <input name="name" aria-label="Tên phòng ban" defaultValue={department.name} required maxLength={100} className="field" />
            <label className="text-sm">Màu
              <input name="color_theme" type="color" defaultValue={department.color_theme} className="ml-2 h-10 w-20 align-middle" />
            </label>
            <ErrorText>{action.error}</ErrorText>
            <button disabled={action.busy} className={primary}>Lưu</button>
          </form>
        </Sheet>
      )}

      {editing && (
        <Sheet title={editing.id ? "Hồ sơ nhân viên" : "Nhân viên mới"} onClose={() => setEditing(null)}>
          <form onSubmit={saveAgent} className="flex flex-col gap-3">
            <input type="hidden" name="department_id" value={editing.department_id} />
            <input name="name" placeholder="Tên" defaultValue={editing.name} required className="field" />
            <input name="role_title" placeholder="Chức danh" defaultValue={editing.role_title} required className="field" />
            <label className="text-sm text-slate-600">
              Kỹ năng và tính cách
              <textarea name="system_prompt" rows={5} defaultValue={editing.system_prompt} required className="field" />
            </label>
            <label className="text-sm text-slate-600">
              Vai trong dây chuyền
              <select name="pipeline_role" defaultValue={editing.pipeline_role ?? ""} className="field">
                <option value="">Không phân vai</option>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-slate-600">
              Mức độ chi tiêu
              {models.data && (
                <select name="model_name" defaultValue={editing.model_name} className="field">
                  {models.data.map((m) => (
                    <option key={m} value={m}>{MODEL_LABELS[m] ?? m}</option>
                  ))}
                </select>
              )}
            </label>
            <ErrorText>{action.error}</ErrorText>
            <button disabled={action.busy} className={primary}>Lưu</button>
            {editing.id && (
              <button type="button" className={secondary} onClick={() => remove(`${base}/agents/${editing.id}`, "Xoá nhân viên này?")}>
                Xoá nhân viên
              </button>
            )}
          </form>
          {editing.id && (
            <Playground
              path={`${base}/agents/${editing.id}`}
              onRollback={() => {
                setEditing(null);
                agents.reload();
              }}
            />
          )}
        </Sheet>
      )}
    </section>
  );
}
