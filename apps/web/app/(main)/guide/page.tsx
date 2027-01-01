"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { Icon } from "@/components/icons";
import { startTour } from "@/components/tour";
import { card, primary } from "@/components/ui";
import { allows, ROLE_NAMES, type Role, SECTIONS } from "@/lib/guide";
import { useMe } from "../layout";

export default function GuidePage() {
  const role = useMe().workspaces[0].role;
  const router = useRouter();
  const filters = useFilters();
  // Tên mục khớp thì hiện cả mục, không thì chỉ hiện câu khớp
  const shown = SECTIONS.map((s) => ({
    ...s,
    items: filters.match(s.title, s.intro) ? s.items : s.items.filter((i) => filters.match(i.q, i.a)),
  })).filter((s) => s.items.length > 0);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Hướng dẫn</h1>
      <div className={`${card} flex flex-wrap items-center gap-3`}>
        <p className="min-w-0 flex-1 basis-64 text-sm text-slate-600">
          Mới dùng lần đầu? Đi theo từng bước, từ khai báo thương hiệu tới video đầu tiên. Vai trò của bạn: <b>{ROLE_NAMES[role as Role]}</b>.
        </p>
        <button
          type="button"
          className={primary}
          onClick={() => {
            startTour();
            router.push("/");
          }}
        >
          Bắt đầu hướng dẫn từng bước
        </button>
      </div>
      <FilterBar filters={filters} placeholder="Tìm trong hướng dẫn, ví dụ: đăng bài" dates={false} />
      {filters.active && shown.length === 0 && <NoResult />}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {shown.map((section) => (
          <div key={section.title} className={`${card} flex flex-col gap-2`}>
            <div className="flex items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
                <Icon name={section.icon} />
              </span>
              <h2 className="flex-1 font-semibold">{section.title}</h2>
              {section.href !== "/guide" && <Link href={section.href} className="text-sm text-indigo-600">Mở trang</Link>}
            </div>
            <p className="text-sm text-slate-500">{section.intro}</p>
            {section.items.map((item) => (
              // Đang tìm thì mở sẵn để thấy nội dung khớp
              <details key={`${item.q}${filters.active}`} open={filters.active} className="border-t border-slate-100 pt-2 text-sm">
                <summary className="cursor-pointer font-medium">
                  {item.q}
                  {item.role && !allows(role, item.role) && (
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">cần quyền {ROLE_NAMES[item.role]}</span>
                  )}
                </summary>
                <p className="mt-1 text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
