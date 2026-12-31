"use client";

import { useRouter } from "next/navigation";
import { logout } from "@/lib/api";
import { useMe } from "./layout";

export default function HomePage() {
  const me = useMe();
  const router = useRouter();

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Chào {me.full_name}</h1>
      {me.workspaces.map((w) => (
        <div key={w.id} className="rounded-xl bg-white p-4 shadow-sm">
          <p className="font-semibold">{w.name}</p>
          <p className="text-sm text-slate-500">Vai trò: {w.role}</p>
        </div>
      ))}
      <button
        type="button"
        onClick={() => logout().then(() => router.replace("/login"))}
        className="rounded-xl border border-slate-300 py-3"
      >
        Đăng xuất
      </button>
    </section>
  );
}
