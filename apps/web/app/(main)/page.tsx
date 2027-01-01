"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { card, ErrorText } from "@/components/ui";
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

type Content = { id: string; topic: string; status: string; approval_status: string };
type Agent = { id: string; department_id: string; status: string };
type Department = { id: string; name: string; color_theme: string };
type Costs = {
  today_usd: string;
  month_usd: string;
  daily_limit_usd: string;
  monthly_limit_usd: string;
  estimate_per_video_usd: string;
  simulated: boolean;
  by_agent: { department: string; cost_usd: string }[];
};
type Video = { id: string; topic: string; views: number; likes: number; comments: number; shares: number };
type Comment = { id: string; comment_text: string; author_name: string | null; intent_category: string | null; action_taken: string | null };
type Planned = { id: string; topic: string; at: string; planned: boolean; publications: { platform: string; status: string }[] };
type Log = { action: string; user: string | null; at: string };

const INTENT: Record<string, string> = { price_inquiry: "Hỏi giá", praise: "Khen", complaint: "Khiếu nại", spam: "Spam", other: "Khác" };
const ACTION: Record<string, string> = {
  create_department: "Thêm phòng ban",
  update_department: "Sửa phòng ban",
  create_agent: "Thêm nhân viên",
  update_agent: "Sửa nhân viên",
  create_product: "Thêm sản phẩm",
  approve_content: "Duyệt video",
  publish_content: "Đăng video",
  create_schedule: "Tạo lịch tự động",
  connect_account: "Kết nối kênh",
  update_budget: "Đổi ngân sách",
};

const usd = (v: string | number) => `$${Number(v).toFixed(2)}`;
const count = (v: number) => v.toLocaleString("vi-VN");

function Panel({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  return (
    <div className={`${card} flex min-w-0 flex-col gap-2`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {href && <Link href={href} className="shrink-0 text-sm text-indigo-600">Xem tất cả</Link>}
      </div>
      {children}
    </div>
  );
}

const Empty = ({ children }: { children: string }) => <p className="text-sm text-slate-500">{children}</p>;

// Thanh ngang một màu, ghi số ngay cạnh
function Bars({ rows, format }: { rows: [string, number][]; format: (v: number) => string }) {
  const max = Math.max(...rows.map(([, v]) => v), 0) || 1;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map(([label, value]) => (
        <li key={label} title={`${label}: ${format(value)}`} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="truncate text-slate-600">{label}</span>
            <span className="font-medium tabular-nums">{format(value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${(value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Budget({ label, spent, limit }: { label: string; spent: string; limit: string }) {
  const ratio = Number(limit) > 0 ? Number(spent) / Number(limit) : 0;
  const [color, note] = ratio >= 1 ? ["bg-red-600", "⛔ Hết hạn mức"] : ratio >= 0.8 ? ["bg-amber-500", "⚠️ Gần hết"] : ["bg-gradient-to-r from-indigo-500 to-violet-500", `còn ${usd(Math.max(Number(limit) - Number(spent), 0))}`];
  return (
    <div className="text-sm">
      <div className="flex justify-between">
        <span className="text-slate-600">{label}</span>
        <span className="font-medium">{usd(spent)} / {usd(limit)}</span>
      </div>
      <div role="meter" aria-label={label} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-2 rounded-full bg-slate-100">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">{Math.round(ratio * 100)}% · {note}</p>
    </div>
  );
}

export default function HomePage() {
  const me = useMe();
  const router = useRouter();
  const workspace = me.workspaces[0];
  const base = `/workspaces/${workspace.id}`;
  // Cố định khoảng thời gian một lần, tránh đổi đường dẫn mỗi lần vẽ lại
  const [range] = useState(() => {
    const now = Date.now();
    return `start=${new Date(now).toISOString()}&end=${new Date(now + 30 * 86400_000).toISOString()}`;
  });
  const content = useLoad<Content[]>(`${base}/content`, 5000);
  const agents = useLoad<Agent[]>(`${base}/agents`, 5000);
  const departments = useLoad<Department[]>(`${base}/departments`);
  const costs = useLoad<Costs>(`${base}/costs`, 30000);
  const videos = useLoad<Video[]>(`${base}/analytics`);
  const comments = useLoad<Comment[]>(`${base}/comments`);
  const upcoming = useLoad<Planned[]>(`${base}/calendar?${range}`);
  // Chỉ quản trị viên xem được nhật ký, vai khác thì ẩn khối này
  const logs = useLoad<Log[]>(`${base}/audit-logs`);

  const items = content.data ?? [];
  const waiting = items.filter((c) => c.status === "waiting_approval");
  const running = items.filter((c) => c.status === "running");
  const broken = items.filter((c) => c.status === "failed" || c.status === "paused_budget");
  const total = (key: "views" | "likes" | "comments" | "shares") => (videos.data ?? []).reduce((sum, v) => sum + Number(v[key]), 0);
  const unanswered = comments.data?.filter((c) => !c.action_taken) ?? [];
  const busy = agents.data?.filter((a) => a.status === "working").length ?? 0;
  const approval: [string, string, number][] = [
    ["Đã duyệt", "bg-green-600", items.filter((c) => c.approval_status === "approved").length],
    ["Chưa duyệt", "bg-amber-400", items.filter((c) => c.approval_status === "pending").length],
    ["Từ chối", "bg-red-500", items.filter((c) => c.approval_status === "rejected").length],
  ];
  const spendByDepartment = new Map<string, number>();
  for (const row of costs.data?.by_agent ?? []) {
    const name = row.department || "Hệ thống";
    spendByDepartment.set(name, (spendByDepartment.get(name) ?? 0) + Number(row.cost_usd));
  }

  const show = (ready: unknown, value: ReactNode) => (ready ? value : "…");
  const stats: [string, ReactNode, string, string, IconName, string][] = [
    ["Chờ duyệt", show(content.data, waiting.length), "video cần bạn xem", "/review", "review", "bg-amber-100 text-amber-700"],
    ["Đang sản xuất", show(content.data, running.length), `${broken.length} lỗi hoặc tạm dừng`, "/review", "spark", "bg-violet-100 text-violet-700"],
    ["Lượt xem", show(videos.data, count(total("views"))), `${videos.data?.length ?? 0} video đã duyệt`, "/analytics", "eye", "bg-sky-100 text-sky-700"],
    ["Tương tác", show(videos.data, count(total("likes") + total("comments") + total("shares"))), `${count(total("likes"))} thích · ${count(total("shares"))} chia sẻ`, "/analytics", "heart", "bg-pink-100 text-pink-700"],
    ["Chi phí hôm nay", show(costs.data, usd(costs.data?.today_usd ?? 0)), `khoảng ${usd(costs.data?.estimate_per_video_usd ?? 0)} / video`, "/costs", "money", "bg-emerald-100 text-emerald-700"],
    ["Bình luận chưa xử lý", show(comments.data, unanswered.length), `${unanswered.filter((c) => c.intent_category === "complaint").length} khiếu nại`, "/community", "chat", "bg-rose-100 text-rose-700"],
    ["Nhân viên AI", show(agents.data, agents.data?.length), `${busy} đang làm việc`, "/office", "users", "bg-indigo-100 text-indigo-700"],
    ["Phòng ban", show(departments.data, departments.data?.length), "trong văn phòng", "/staff", "office", "bg-teal-100 text-teal-700"],
  ];
  const error = content.error || agents.error || costs.error || videos.error;

  return (
    <section className="flex flex-col gap-4">
      <div className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl bg-[#0d1324] p-5 text-white lg:p-7">
        <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-violet-600/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-40 size-64 rounded-full bg-cyan-500/30 blur-3xl" />
        <div className="relative">
          <h1 className="text-2xl font-bold lg:text-3xl">Chào {me.full_name}</h1>
          <p className="text-sm text-slate-300">
            {workspace.name} · {workspace.role}
            {costs.data?.simulated && " · AI đang giả lập"}
          </p>
        </div>
        <div className="relative flex gap-2">
          <Link href="/review" className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-indigo-50">
            Tạo video mới
          </Link>
          <button type="button" onClick={() => logout().then(() => router.replace("/login"))} className="flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm transition hover:bg-white/10">
            <Icon name="logout" className="size-4" />
            Đăng xuất
          </button>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value, note, href, icon, tint]) => (
          <Link key={label} href={href} className={`${card} transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-lg`}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm text-slate-500">{label}</p>
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tint}`}>
                <Icon name={icon} />
              </span>
            </div>
            <p className="text-2xl font-bold tracking-tight">{value}</p>
            <p className="text-xs text-slate-500">{note}</p>
          </Link>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Lượt xem theo video" href="/analytics">
          {videos.data?.length ? <Bars rows={videos.data.slice(0, 6).map((v) => [v.topic, Number(v.views)])} format={count} /> : <Empty>Chưa có video nào được duyệt.</Empty>}
        </Panel>

        <Panel title="Ngân sách" href="/costs">
          {costs.data && (
            <>
              <Budget label="Hôm nay" spent={costs.data.today_usd} limit={costs.data.daily_limit_usd} />
              <Budget label="Tháng này" spent={costs.data.month_usd} limit={costs.data.monthly_limit_usd} />
              <h3 className="mt-2 text-sm font-semibold">Theo phòng ban (tháng)</h3>
              {spendByDepartment.size ? <Bars rows={[...spendByDepartment].sort((a, b) => b[1] - a[1]).slice(0, 5)} format={(v) => `$${v.toFixed(3)}`} /> : <Empty>Chưa phát sinh chi phí.</Empty>}
            </>
          )}
        </Panel>

        <Panel title="Tình trạng nội dung" href="/review">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100">
            {approval.map(([label, color, n]) => n > 0 && <div key={label} title={`${label}: ${n}`} className={color} style={{ flex: n }} />)}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {approval.map(([label, color, n]) => (
              <li key={label} className="flex items-center gap-1.5">
                <span className={`size-2.5 rounded-full ${color}`} />
                {label} <b>{n}</b>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">Tính trên {items.length} nội dung mới nhất.</p>
          <h3 className="mt-2 text-sm font-semibold">Cần bạn duyệt</h3>
          {waiting.length === 0 && <Empty>Không có video nào đang chờ.</Empty>}
          {waiting.slice(0, 5).map((c) => (
            <Link key={c.id} href="/review" className="flex justify-between gap-3 border-t border-slate-100 py-1.5 text-sm hover:text-indigo-600">
              <span className="truncate">{c.topic}</span>
              <span className="text-indigo-600">Xem</span>
            </Link>
          ))}
        </Panel>

        <Panel title="Sắp đăng (30 ngày)" href="/calendar">
          {upcoming.data?.filter((p) => p.planned).length === 0 && <Empty>Chưa lên lịch bài nào.</Empty>}
          {upcoming.data?.filter((p) => p.planned).slice(0, 5).map((p) => (
            <div key={p.id} className="flex justify-between gap-3 border-t border-slate-100 py-1.5 text-sm">
              <span className="truncate">{p.topic}</span>
              <span className="shrink-0 text-slate-500">{new Date(p.at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}</span>
            </div>
          ))}
        </Panel>

        <Panel title="Bình luận cần xử lý" href="/community">
          {comments.data && unanswered.length === 0 && <Empty>Đã xử lý hết.</Empty>}
          {unanswered.slice(0, 5).map((c) => (
            <Link key={c.id} href="/community" className="border-t border-slate-100 py-1.5 text-sm hover:text-indigo-600">
              <p className="truncate">{c.comment_text}</p>
              <p className="text-xs text-slate-500">{c.author_name ?? "Ẩn danh"} · {INTENT[c.intent_category ?? "other"]}</p>
            </Link>
          ))}
        </Panel>

        <Panel title="Phòng ban" href="/office">
          <ul className="flex flex-col text-sm">
            {departments.data?.map((d) => {
              const members = agents.data?.filter((a) => a.department_id === d.id) ?? [];
              const working = members.filter((a) => a.status === "working").length;
              return (
                <li key={d.id} className="flex items-center gap-2 border-t border-slate-100 py-1.5">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color_theme }} />
                  <span className="truncate">{d.name}</span>
                  <span className="ml-auto shrink-0 text-slate-500">{members.length} người · {working} đang làm</span>
                </li>
              );
            })}
          </ul>
        </Panel>

        {logs.data && (
          <Panel title="Hoạt động gần đây" href="/audit">
            {logs.data.length === 0 && <Empty>Chưa có hoạt động.</Empty>}
            {logs.data.slice(0, 6).map((log, i) => (
              <div key={i} className="flex justify-between gap-3 border-t border-slate-100 py-1.5 text-sm">
                <span className="truncate">{ACTION[log.action] ?? log.action} · <span className="text-slate-500">{log.user ?? "Hệ thống"}</span></span>
                <span className="shrink-0 text-slate-500">{new Date(log.at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}</span>
              </div>
            ))}
          </Panel>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:hidden">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className={card}>{label}</Link>
        ))}
      </div>
    </section>
  );
}
