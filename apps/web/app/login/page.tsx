"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { primary } from "@/components/ui";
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
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col items-center justify-center gap-6 bg-[#0d1324] p-6 text-center lg:p-12">
        <h1>
          <img src="/logo-full.webp" alt="AI Marketing Office" width={744} height={505} className="h-auto w-full max-w-xs lg:max-w-lg" />
        </h1>
        <p className="hidden max-w-md text-slate-400 lg:block">
          Đội ngũ AI lên ý tưởng, viết kịch bản và dựng video. Bạn chỉ cần duyệt.
        </p>
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-col justify-center gap-4 p-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{isRegister ? "Tạo tài khoản" : "Chào mừng trở lại"}</h2>
          <p className="text-sm text-slate-500">{isRegister ? "Mở văn phòng AI của bạn trong một phút." : "Đăng nhập để vào văn phòng của bạn."}</p>
        </div>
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
        <button disabled={busy} className={primary}>
          {isRegister ? "Tạo tài khoản" : "Đăng nhập"}
        </button>
      </form>
      <button type="button" onClick={() => setRegister(!isRegister)} className="text-sm text-indigo-600">
        {isRegister ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"}
      </button>
      </div>
    </main>
  );
}
