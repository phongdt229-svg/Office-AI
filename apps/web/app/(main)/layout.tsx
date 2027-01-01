"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Invitations } from "@/components/invitations";
import { Notifications } from "@/components/notifications";
import { Tour } from "@/components/tour";
import { api, ApiError, type Me } from "@/lib/api";

type Item = { href: string; label: string; icon: IconName };

const TABS: Item[] = [
  { href: "/", label: "Trang chủ", icon: "home" },
  { href: "/office", label: "Văn phòng", icon: "office" },
  { href: "/review", label: "Duyệt bài", icon: "review" },
  { href: "/staff", label: "Nhân sự", icon: "users" },
  { href: "/costs", label: "Chi phí", icon: "money" },
];

const MENU: [string, Item[]][] = [
  ["Làm việc", [
    { href: "/", label: "Tổng quan", icon: "home" },
    { href: "/office", label: "Văn phòng", icon: "office" },
    { href: "/review", label: "Duyệt bài", icon: "review" },
    { href: "/calendar", label: "Lịch nội dung", icon: "calendar" },
  ]],
  ["Theo dõi", [
    { href: "/analytics", label: "Hiệu quả", icon: "chart" },
    { href: "/community", label: "Bình luận", icon: "chat" },
    { href: "/costs", label: "Chi phí", icon: "money" },
  ]],
  ["Thiết lập", [
    { href: "/staff", label: "Nhân sự", icon: "users" },
    { href: "/brand", label: "Thương hiệu", icon: "brand" },
    { href: "/products", label: "Sản phẩm", icon: "box" },
    { href: "/settings", label: "Tự động hoá", icon: "bolt" },
    { href: "/audit", label: "Nhật ký", icon: "log" },
    { href: "/account", label: "Tài khoản", icon: "user" },
    { href: "/guide", label: "Hướng dẫn", icon: "help" },
  ]],
];

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;

function Brand() {
  return (
    <p className="flex items-center gap-2.5 whitespace-nowrap px-1 py-2 text-[15px] font-bold text-white">
      <img src="/logo-mark.png" alt="" width={36} height={36} className="rounded-xl ring-1 ring-white/10" />
      AI Marketing Office
    </p>
  );
}

function Nav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <>
      <Brand />
      <nav className="flex flex-col gap-0.5">
        {MENU.map(([group, items]) => (
          <div key={group} className="flex flex-col gap-0.5">
            <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{group}</p>
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={pathname === item.href ? "page" : undefined}
                className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition hover:bg-white/5 hover:text-white aria-[current=page]:bg-gradient-to-r aria-[current=page]:from-indigo-600 aria-[current=page]:to-violet-600 aria-[current=page]:font-semibold aria-[current=page]:text-white aria-[current=page]:shadow-lg aria-[current=page]:shadow-indigo-900/40"
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
    </>
  );
}

// Thanh dưới chỉ đủ 5 mục, các trang còn lại mở từ nút ☰
function MobileMenu({ pathname, name }: { pathname: string; name: string }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();

  return (
    <div className="lg:hidden">
      <header className="fixed inset-x-0 top-0 z-[9] flex h-16 items-center gap-2 border-b border-slate-200 bg-white/85 px-3 backdrop-blur-lg">
        <button type="button" aria-label="Mở menu" onClick={() => drawer.current?.showModal()} className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white shadow-xs">
          <Icon name="menu" className="size-6" />
        </button>
        <img src="/logo-mark.png" alt="" width={32} height={32} className="rounded-lg" />
        <p className="text-sm font-bold">AI Marketing Office</p>
      </header>
      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-[#0d1324] text-slate-300 backdrop:bg-slate-950/50"
      >
        <div className="flex min-h-full flex-col gap-1 p-3">
          <button type="button" onClick={close} className="self-end p-2 text-sm text-slate-400">Đóng</button>
          <Nav pathname={pathname} onNavigate={close} />
          <p className="mt-auto truncate border-t border-white/10 px-3 pt-3 text-sm">{name}</p>
        </div>
      </dialog>
    </div>
  );
}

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

  // Mọi trang đều cần một workspace
  if (me.workspaces.length === 0) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <Invitations invitations={me.invitations} />
        <p className="text-slate-500">Bạn chưa thuộc workspace nào.</p>
      </div>
    );
  }

  return (
    <MeContext.Provider value={me}>
      <MobileMenu pathname={pathname} name={me.full_name} />
      <Notifications base={`/workspaces/${me.workspaces[0].id}`} />
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col overflow-y-auto bg-[#0d1324] p-3 text-slate-300 lg:flex">
        <Nav pathname={pathname} />
        <div className="mt-auto flex items-center gap-2.5 border-t border-white/10 pl-1 pr-11 pt-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 text-sm font-bold text-white">
            {me.full_name.trim().charAt(0).toUpperCase()}
          </span>
          <span className="truncate text-sm">{me.full_name}</span>
        </div>
      </aside>
      <main className="p-4 pb-24 pt-16 lg:ml-60 lg:p-8">
        <div className="mx-auto max-w-7xl">
          <Invitations invitations={me.invitations} />
          <Tour userId={me.id} workspaceId={me.workspaces[0].id} role={me.workspaces[0].role} />
          {children}
        </div>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((tab) => (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={pathname === tab.href ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-slate-500 aria-[current=page]:font-semibold aria-[current=page]:text-indigo-600"
              >
                <Icon name={tab.icon} className="size-6" />
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </MeContext.Provider>
  );
}
