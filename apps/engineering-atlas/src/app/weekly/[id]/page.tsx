import { notFound } from "next/navigation";
import Workstation from "@/components/Workstation";
import { weeklyEdition } from "@/data/weekly";

export function generateStaticParams() { return [{ id: weeklyEdition.id }]; }
export default async function WeeklyEditionPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await params).id !== weeklyEdition.id) notFound();
  return <Workstation initialMode="weekly" />;
}
