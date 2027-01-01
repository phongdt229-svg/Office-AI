"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { authenticate } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [isRegister, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await authenticate(isRegister ? "/auth/register" : "/auth/login", body);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Có lỗi xảy ra");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1>
        <img src="/logo-full.webp" alt="AI Marketing Office" width={744} height={505} className="h-auto w-full rounded-2xl" />
      </h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {isRegister && (
          <>
            <input name="full_name" placeholder="Họ tên" required className="field" />
            <input name="workspace_name" placeholder="Tên cửa hàng / công ty" required className="field" />
          </>
        )}
        <input name="email" type="email" placeholder="Email" autoComplete="email" required className="field" />
        <input
          name="password"
          type="password"
          placeholder="Mật khẩu"
          autoComplete={isRegister ? "new-password" : "current-password"}
          minLength={isRegister ? 8 : undefined}
          required
          className="field"
        />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="rounded-xl bg-blue-700 py-3 font-semibold text-white disabled:opacity-60">
          {isRegister ? "Tạo tài khoản" : "Đăng nhập"}
        </button>
      </form>
      <button type="button" onClick={() => setRegister(!isRegister)} className="text-sm text-blue-700">
        {isRegister ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"}
      </button>
    </main>
  );
}
