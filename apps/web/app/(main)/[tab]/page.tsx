import { notFound } from "next/navigation";

const TITLES: Record<string, string> = {
  office: "Văn phòng 3D",
  review: "Duyệt bài",
  staff: "Nhân sự",
  costs: "Chi phí",
};

export default async function PlaceholderPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  if (!(tab in TITLES)) notFound();
  return (
    <section>
      <h1 className="text-2xl font-bold">{TITLES[tab]}</h1>
      <p className="mt-2 text-slate-500">Tính năng đang được xây dựng.</p>
    </section>
  );
}
