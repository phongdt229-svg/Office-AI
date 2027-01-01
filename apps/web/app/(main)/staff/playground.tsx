"use client";

import { type FormEvent, useState } from "react";
import { ErrorText, secondary } from "@/components/ui";
import { api } from "@/lib/api";
import { send, useAction, useLoad } from "@/lib/hooks";

type Version = { version_number: number; system_prompt: string; change_note: string | null };

export function Playground({ path, onRollback }: { path: string; onRollback: () => void }) {
  const versions = useLoad<Version[]>(`${path}/versions`);
  const action = useAction();
  const [reply, setReply] = useState("");

  async function chat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)));
    await action.run(async () => setReply((await api<{ reply: string }>(`${path}/chat`, { method: "POST", body })).reply));
  }

  return (
    <>
      <form onSubmit={chat} className="flex gap-2">
        <input name="message" placeholder="Chat thử với nhân viên này" required className="field" />
        <button disabled={action.busy} className={secondary}>Gửi</button>
      </form>
      {reply && <p className="rounded-lg bg-indigo-50 p-2 text-sm">{reply}</p>}
      <ErrorText>{action.error}</ErrorText>
      <details>
        <summary className="cursor-pointer text-sm text-slate-600">Lịch sử kỹ năng ({versions.data?.length ?? 0})</summary>
        {versions.data?.map((v, i) => (
          <div key={v.version_number} className="flex items-start gap-2 border-t border-slate-100 py-2 text-sm">
            <p className="flex-1">Bản {v.version_number}: {v.system_prompt.slice(0, 120)}</p>
            {i > 0 && (
              <button
                type="button"
                className="text-indigo-600"
                onClick={async () => {
                  if (await action.run(() => send(`${path}/versions/${v.version_number}/rollback`, "POST"))) onRollback();
                }}
              >
                Khôi phục
              </button>
            )}
          </div>
        ))}
      </details>
    </>
  );
}
