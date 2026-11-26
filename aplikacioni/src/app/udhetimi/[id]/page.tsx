import Link from "next/link";
import { notFound } from "next/navigation";
import { gjejUdhetimin } from "@/lib/udhetimet";
import { GabimDatabaze } from "@/components/GabimDatabaze";
import Preferimi from "@/components/Preferimi";
import { profiliIm } from "@/lib/lejet";
import { lexoGjendjen } from "@/lib/gjendja";
import { etiketatStatusit } from "@/lib/mesazhet-kerkesat";
export const dynamic = "force-dynamic";
export default async function Detajet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let udhetim, profil, kerkesa;
  try {
    [udhetim, profil] = await Promise.all([gjejUdhetimin(id), profiliIm()]);
    if (udhetim && profil?.roli === "udhetar") {
      const state = await lexoGjendjen(id);
      kerkesa = state?.kerkesat.find(k => k.statusi === "pending" || k.statusi === "accepted");
    }
  }
  catch { return <GabimDatabaze />; }
  if (!udhetim) notFound();
  const booking = `/udhetimi/${encodeURIComponent(id)}/kerko`;
  return <main><Link href="/">← Kthehu te lista</Link>
    <h1>{udhetim.nisja} – {udhetim.destinacioni}</h1>
    <p>Ora: {udhetim.ora}</p><p>Vendtakimi: {udhetim.vendtakimi}</p>
    <p>Vende të lira: {udhetim.vende}</p>
    {profil?.roli !== "shofer" && (kerkesa ? <>
      <p>Statusi i kërkesës: <strong>{etiketatStatusit[kerkesa.statusi]}</strong></p>
      <Link href={booking}>Shiko kërkesën</Link>
    </> : udhetim.vende > 0 ? <Link className="action" href={booking}>Kërko vend</Link>
      : <><button disabled>Kërko vend</button><p>Nuk ka vende të lira.</p></>)}
    <Preferimi key={`favorite-${udhetim.id}`} id={udhetim.id} />
  </main>;
}
