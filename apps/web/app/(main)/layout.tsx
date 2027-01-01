"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";

const TABS = [
  { href: "/", label: "Trang chủ", icon: "🏠" },
  { href: "/office", label: "Văn phòng", icon: "🏢" },
  { href: "/review", label: "Duyệt bài", icon: "✅" },
  { href: "/staff", label: "Nhân sự", icon: "👥" },
  { href: "/costs", label: "Chi phí", icon: "💰" },
];

const MENU = [
  { href: "/", label: "Tổng quan", icon: "🏠" },
  { href: "/office", label: "Văn phòng", icon: "🏢" },
  { href: "/review", label: "Duyệt bài", icon: "✅" },
  { href: "/calendar", label: "Lịch nội dung", icon: "🗓️" },
  { href: "/analytics", label: "Hiệu quả", icon: "📈" },
  { href: "/community", label: "Bình luận", icon: "💬" },
  { href: "/staff", label: "Nhân sự", icon: "👥" },
  { href: "/brand", label: "Thương hiệu", icon: "🎨" },
  { href: "/products", label: "Sản phẩm", icon: "📦" },
  { href: "/costs", label: "Chi phí", icon: "💰" },
  { href: "/settings", label: "Tự động hoá", icon: "⚙️" },
  { href: "/audit", label: "Nhật ký", icon: "📜" },
  { href: "/account", label: "Tài khoản", icon: "👤" },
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
      .then((data) => {
        // Workspace đã chọn đứng đầu: mọi trang dùng workspaces[0]
        const chosen = localStorage.getItem("workspace");
        data.workspaces.sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen));
        setMe(data);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setError("Không kết nối được máy chủ. Hãy tải lại trang.");
      });
  }, [router]);

  if (!me) return <p className="p-6 text-slate-500">{error || "Đang tải..."}</p>;

  return (
    <MeContext.Provider value={me}>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 overflow-y-auto border-r border-slate-200 bg-white p-3 lg:flex">
        <p className="flex items-center gap-2 whitespace-nowrap px-1 py-2 text-[15px] font-bold text-blue-700">
          <img src="/logo-mark.png" alt="" width={36} height={36} className="rounded-lg" />
          AI Marketing Office
        </p>
        {MENU.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-blue-50 aria-[current=page]:font-semibold aria-[current=page]:text-blue-700"
          >
            <span aria-hidden>{item.icon}</span>
            {item.label}
          </Link>
        ))}
        <p className="mt-auto truncate px-3 pt-4 text-sm text-slate-500">{me.full_name}</p>
      </aside>
      <main className="p-4 pb-24 lg:ml-60 lg:p-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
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
