"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { card, secondary } from "@/components/ui";
import { logout } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useMe } from "./layout";

const LINKS = [
  ["/calendar", "🗓️ Lịch nội dung"],
  ["/analytics", "📈 Hiệu quả"],
  ["/community", "💬 Bình luận"],
  ["/brand", "🎨 Thương hiệu"],
  ["/products", "📦 Sản phẩm"],
  ["/settings", "⚙️ Tự động hoá"],
  ["/audit", "📜 Nhật ký"],
  ["/account", "👤 Tài khoản"],
];

export default function HomePage() {
  const me = useMe();
  const router = useRouter();
  const workspace = me.workspaces[0];
  const base = `/workspaces/${workspace.id}`;
  const content = useLoad<{ id: string; topic: string; status: string }[]>(`${base}/content`, 5000);
  const agents = useLoad<unknown[]>(`${base}/agents`);
  const costs = useLoad<{ today_usd: string; daily_limit_usd: string; month_usd: string }>(`${base}/costs`);

  const waiting = content.data?.filter((c) => c.status === "waiting_approval") ?? [];
  const stats = [
    ["Chờ duyệt", content.data ? waiting.length : "…", "/review"],
    ["Đang sản xuất", content.data?.filter((c) => c.status === "running").length ?? "…", "/review"],
    ["Chi phí hôm nay", costs.data ? `$${Number(costs.data.today_usd).toFixed(2)} / $${Number(costs.data.daily_limit_usd).toFixed(2)}` : "…", "/costs"],
    ["Nhân viên AI", agents.data?.length ?? "…", "/staff"],
  ] as const;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Chào {me.full_name}</h1>
          <p className="text-slate-500">{workspace.name} · {workspace.role}</p>
        </div>
        <button type="button" onClick={() => logout().then(() => router.replace("/login"))} className={secondary}>
          Đăng xuất
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, value, href]) => (
          <Link key={label} href={href} className={`${card} hover:shadow-md`}>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </Link>
        ))}
      </div>
      <div className={card}>
        <h2 className="mb-2 font-semibold">Cần bạn duyệt</h2>
        {waiting.length === 0 && <p className="text-sm text-slate-500">Không có video nào đang chờ.</p>}
        {waiting.slice(0, 8).map((c) => (
          <Link key={c.id} href="/review" className="flex justify-between border-t border-slate-100 py-2 hover:text-blue-700">
            <span>{c.topic}</span>
            <span className="text-sm text-blue-700">Xem</span>
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className={card}>{label}</Link>
        ))}
      </div>
    </section>
  );
}
