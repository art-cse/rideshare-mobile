import Link from "next/link";
import { redirect } from "next/navigation";
import Hyrja from "@/components/Hyrja";
import HyrjaLokale from "@/components/HyrjaLokale";
import { profiliIm } from "@/lib/lejet";
export const dynamic = "force-dynamic";
const mesazhet: Record<string, string> = {
  hyr: "Hyr në llogari para se të ndryshosh udhëtimin.",
  ndaluar: "Nuk ke leje për këtë udhëtim. Ora nuk ndryshoi.",
  fushe: "Shkruaj një orë të vlefshme, p.sh. 08:25. ID duhet të jetë 1, 2 ose 3.",
  ruajtur: "Ora u ruajt me sukses. Kontrollo listën dhe detajet.",
  databaza: "Nuk u lidhëm me databazën. Provo përsëri.",
};
export default async function Panel({ searchParams }: {
  searchParams: Promise<{ m?: string | string[]; udhetimi?: string | string[] }>;
}) {
  const { m, udhetimi } = await searchParams;
  const bookingId = typeof udhetimi === "string" && udhetimi.length <= 100 && /^[\w-]+$/.test(udhetimi)
    ? encodeURIComponent(udhetimi) : null;
  const callbackUrl = bookingId ? `/panel?udhetimi=${bookingId}` : "/panel";
  let p;
  try { p = await profiliIm(); }
  catch { return <main><h1>Paneli im</h1><p role="alert">{mesazhet.databaza}</p>
    <Link href="/panel">Provo përsëri</Link><p><Link href="/">Kthehu te lista</Link></p></main>; }
  if (p) {
    if (p.roli === "udhetar" && bookingId) redirect(`/udhetimi/${bookingId}/kerko`);
    redirect(`${p.roli === "shofer" ? "/shofer" : "/kerkesat"}${typeof m === "string" && Object.hasOwn(mesazhet, m) ? `?m=${encodeURIComponent(m)}` : ""}`);
  }
  const mesazh = typeof m === "string" && Object.hasOwn(mesazhet, m) ? mesazhet[m] : null;
  return <main><Link href="/">← Kthehu te lista</Link><h1>Paneli im</h1>
    {mesazh && <p role="status">{mesazh}</p>}
    <p>{bookingId ? "Hyr në llogari për të kërkuar një vend." : "Hyr me përdoruesin tënd ose me GitHub."}</p>
    <HyrjaLokale callbackUrl={callbackUrl} />
    <Hyrja brenda={false} callbackUrl={callbackUrl} />
  </main>;
}
