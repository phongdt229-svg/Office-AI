"use client";

import { type FormEvent, useState } from "react";
import { ErrorText, primary } from "@/components/ui";
import { send, useAction, useLoad } from "@/lib/hooks";
import { useMe } from "../layout";

type Kit = {
  brand_name: string;
  tone_of_voice: string | null;
  banned_keywords: string[];
  pronunciation_dict: Record<string, string>;
};

export default function BrandPage() {
  const base = `/workspaces/${useMe().workspaces[0].id}`;
  const kit = useLoad<Kit | null>(`${base}/brand-kit`);
  const action = useAction();
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const lines = (value: string) => value.split("\n").map((l) => l.trim()).filter(Boolean);
    const body = {
      brand_name: data.brand_name,
      tone_of_voice: data.tone_of_voice,
      banned_keywords: lines(data.banned_keywords),
      pronunciation_dict: Object.fromEntries(
        lines(data.pronunciation)
          .map((l) => l.split("=").map((part) => part.trim()))
          .filter(([word, sound]) => word && sound),
      ),
    };
    setSaved(await action.run(() => send(`${base}/brand-kit`, "PUT", body)));
  }

  if (kit.data === undefined) return <ErrorText>{kit.error}</ErrorText>;
  const current = kit.data;
  return (
    <form onSubmit={save} onChange={() => setSaved(false)} className="flex max-w-3xl flex-col gap-3">
      <h1 className="text-2xl font-bold">Thương hiệu</h1>
      <input name="brand_name" placeholder="Tên thương hiệu" required defaultValue={current?.brand_name} className="field" />
      <label className="text-sm">Giọng văn
        <textarea name="tone_of_voice" rows={3} defaultValue={current?.tone_of_voice ?? ""} className="field" />
      </label>
      <label className="text-sm">Từ khoá cấm (mỗi dòng một từ)
        <textarea name="banned_keywords" rows={3} defaultValue={current?.banned_keywords.join("\n")} className="field" />
      </label>
      <label className="text-sm">Cách đọc (mỗi dòng: từ = cách đọc)
        <textarea
          name="pronunciation"
          rows={3}
          placeholder="Shopee = Sóp-pi"
          defaultValue={Object.entries(current?.pronunciation_dict ?? {}).map(([k, v]) => `${k} = ${v}`).join("\n")}
          className="field"
        />
      </label>
      <ErrorText>{action.error}</ErrorText>
      <button disabled={action.busy} className={primary}>{saved ? "Đã lưu ✓" : "Lưu"}</button>
    </form>
  );
}
