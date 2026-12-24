import Link from "next/link";
import { KartaUdhetimi } from "@/components/KartaUdhetimi";
import { GabimDatabaze } from "@/components/GabimDatabaze";
import { filtroSipasNisjes, qytetetENisjes } from "@/lib/filtri";
import { lexoUdhetimet, type Udhetim } from "@/lib/udhetimet";
export const dynamic = "force-dynamic";
export default async function Home({ searchParams }: {
  searchParams: Promise<{ nisja?: string | string[] }>;
}) {
  const { nisja } = await searchParams;
  let udhetimet: Udhetim[];
  try { udhetimet = await lexoUdhetimet(); }
  catch { return <GabimDatabaze />; }
  const qytetet = qytetetENisjes(udhetimet);
  const kerkuar = typeof nisja === "string" ? nisja.trim().slice(0, 200) : "";
  // Vlera e zgjedhur merr shkrimin e listës, që <select> ta shfaqë edhe për "?nisja=gjilan".
  const zgjedhur = filtroSipasNisjes(qytetet.map(q => ({ nisja: q })), kerkuar)[0]?.nisja;
  const rezultati = filtroSipasNisjes(udhetimet, kerkuar);
  return <main><p className="eyebrow">RideShare · AAB</p>
    <h1>Udhëtimet për AAB</h1>
    <Link href="/panel">Hyr / Paneli im</Link>
    <p>Zgjidh një udhëtim për të parë orën, vendtakimin dhe vendet e lira.</p>
    {udhetimet.length === 0 ? <p>Nuk ka udhëtime për momentin.</p> : <>
      <form action="/" method="get" role="search">
        <label htmlFor="nisja">Qyteti i nisjes</label>
        <select key={kerkuar} id="nisja" name="nisja" defaultValue={kerkuar ? zgjedhur : ""}>
          <option value="">Të gjitha</option>
          {qytetet.map(q => <option key={q} value={q}>{q}</option>)}
        </select>{" "}
        <button type="submit">Kërko</button>
      </form>
      {kerkuar && <p role="status">{rezultati.length === 0 ? "Nuk ka udhëtime" : `${rezultati.length} udhëtim${rezultati.length === 1 ? "" : "e"}`} nga {zgjedhur ?? kerkuar}. <Link href="/">Shfaq të gjitha</Link></p>}
      <div className="trip-list">{rezultati.map(u => <KartaUdhetimi key={u.id} udhetim={u} />)}</div>
    </>}
  </main>;
}
