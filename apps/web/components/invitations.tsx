"use client";

import { ErrorText, primary } from "@/components/ui";
import { send, useAction } from "@/lib/hooks";
import type { Me } from "@/lib/api";

export function Invitations({ invitations }: { invitations: Me["invitations"] }) {
  const action = useAction();

  async function answer(id: string, method: "POST" | "DELETE") {
    // Tải lại để danh sách workspace và quyền được cập nhật ở mọi nơi
    if (await action.run(() => send(`/workspaces/${id}/invitation`, method))) window.location.reload();
  }

  if (invitations.length === 0) return null;

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm">
      {invitations.map((w) => (
        <div key={w.id} className="flex flex-wrap items-center gap-2">
          <p className="flex-1">Bạn được mời vào <b>{w.name}</b> với vai trò {w.role}.</p>
          <button type="button" disabled={action.busy} className={primary} onClick={() => answer(w.id, "POST")}>Đồng ý</button>
          <button type="button" disabled={action.busy} className="text-red-600" onClick={() => answer(w.id, "DELETE")}>Từ chối</button>
        </div>
      ))}
      <ErrorText>{action.error}</ErrorText>
    </div>
  );
}
