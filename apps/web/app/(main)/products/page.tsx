"use client";

import { type FormEvent, useState } from "react";
import { card, ErrorText, primary, secondary, Sheet } from "@/components/ui";
import { api } from "@/lib/api";
import { send, useAction, useLoad } from "@/lib/hooks";
import { FilterBar, NoResult, useFilters } from "@/components/filters";
import { useMe } from "../layout";

type Product = {
  id: string;
  name: string;
  price: string | null;
  usp: string | null;
  promotion_info: string | null;
  purchase_url: string | null;
  media_assets: string[];
  created_at: string;
};

export default function ProductsPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const products = useLoad<Product[]>(`${base}/products`);
  const action = useAction();
  const filters = useFilters();
  const shown = products.data?.filter((x) => filters.match(x.name, x.usp, x.promotion_info) && filters.inRange(x.created_at));
  const [editing, setEditing] = useState<Partial<Product> | null>(null);

  async function done(ok: boolean) {
    if (!ok) return;
    setEditing(null);
    products.reload();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const body = { ...data, price: data.price || null, purchase_url: data.purchase_url || null };
    const path = editing?.id ? `${base}/products/${editing.id}` : `${base}/products`;
    done(await action.run(() => send(path, editing?.id ? "PUT" : "POST", body)));
  }

  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    done(await action.run(() => api(`${base}/products/${editing!.id}/media`, { method: "POST", body: form })));
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Sản phẩm</h1>
      <ErrorText>{products.error}</ErrorText>
      <FilterBar filters={filters} placeholder="Tìm sản phẩm" />
      {filters.active && shown?.length === 0 && <NoResult />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {shown?.map((p) => (
        <button key={p.id} type="button" onClick={() => setEditing(p)} className={`${card} text-left`}>
          <p className="font-semibold">{p.name}</p>
          <p className="text-sm text-slate-500">
            {p.price ? `${Number(p.price).toLocaleString("vi-VN")} đ` : "Chưa có giá"} · {p.media_assets.length} file
          </p>
        </button>
      ))}
      </div>
      <button type="button" className={`${primary} self-start`} onClick={() => setEditing({})}>Thêm sản phẩm</button>
      {editing && (
        <Sheet title={editing.id ? "Sửa sản phẩm" : "Sản phẩm mới"} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="flex flex-col gap-3">
            <input name="name" placeholder="Tên sản phẩm" required defaultValue={editing.name} className="field" />
            <input name="price" type="number" min="0" placeholder="Giá (đ)" defaultValue={editing.price ?? ""} className="field" />
            <textarea name="usp" placeholder="Điểm mạnh" defaultValue={editing.usp ?? ""} className="field" />
            <textarea name="promotion_info" placeholder="Ưu đãi" defaultValue={editing.promotion_info ?? ""} className="field" />
            <input name="purchase_url" type="url" placeholder="Link mua" defaultValue={editing.purchase_url ?? ""} className="field" />
            <ErrorText>{action.error}</ErrorText>
            <button disabled={action.busy} className={primary}>Lưu</button>
          </form>
          {editing.id && (
            <>
              <label className="text-sm">Thêm ảnh hoặc video thật (ảnh và video MP4 được dùng để dựng video)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,audio/mpeg"
                  onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
                  className="field"
                />
              </label>
              <button
                type="button"
                className={secondary}
                onClick={async () => {
                  if (window.confirm("Xoá sản phẩm này?")) done(await action.run(() => send(`${base}/products/${editing.id}`, "DELETE")));
                }}
              >
                Xoá sản phẩm
              </button>
            </>
          )}
        </Sheet>
      )}
    </section>
  );
}
