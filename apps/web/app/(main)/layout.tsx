"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";

const TABS = [
  { href: "/", label: "Trang chủ", icon: "🏠" },
  { href: "/office", label: "Văn phòng 3D", icon: "🏢" },
  { href: "/review", label: "Duyệt bài", icon: "✅" },
  { href: "/staff", label: "Nhân sự", icon: "👥" },
  { href: "/costs", label: "Chi phí", icon: "💰" },
];

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;

export default function MainLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Me>("/auth/me")
      .then(setMe)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setError("Không kết nối được máy chủ. Hãy tải lại trang.");
      });
  }, [router]);

  if (!me) return <p className="p-6 text-slate-500">{error || "Đang tải..."}</p>;

  return (
    <MeContext.Provider value={me}>
      <main className="mx-auto max-w-2xl p-4 pb-24">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((tab) => (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={pathname === tab.href ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center text-[11px] text-slate-500 aria-[current=page]:font-semibold aria-[current=page]:text-blue-700"
              >
                <span aria-hidden className="text-xl">{tab.icon}</span>
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </MeContext.Provider>
  );
}
