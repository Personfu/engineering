import { notFound } from "next/navigation";
import Workstation from "@/components/Workstation";
import { catalog, entryBySlug } from "@/data/catalog";

export function generateStaticParams() { return catalog.missions.map(({ slug }) => ({ slug })); }
export default async function MissionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = entryBySlug.get(slug);
  if (!item || !catalog.missions.some((value) => value.slug === slug)) notFound();
  return <Workstation initialItemId={item.id} />;
}
