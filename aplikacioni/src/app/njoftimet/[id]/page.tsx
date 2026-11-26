import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hapNjoftimin, njoftimIdVlen } from "@/lib/njoftimet";
import DetajNjoftimi from "@/components/DetajNjoftimi";

export const dynamic = "force-dynamic";

export default async function DetajPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!njoftimIdVlen(id)) notFound();
  const result = await hapNjoftimin(id).catch(() => null);
  if (!result) return <main>
    <h1>Njoftimi</h1><p role="alert">Njoftimi nuk mund të hapet tani.</p>
    <Link href="/njoftimet">Kthehu te njoftimet</Link>
  </main>;
  if (result.status === "hyr") redirect("/panel");
  if (result.status === "mungon") notFound();
  return <DetajNjoftimi key={`${result.perdoruesi}:${id}`} id={id} {...result} />;
}
