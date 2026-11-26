import Link from "next/link";
import { notFound } from "next/navigation";
import VendtakimiDemo from "../../../tests/fixtures/VendtakimiDemo";

export const dynamic = "force-dynamic";

export default function Java08Test() {
  if (process.env.RIDESHARE_LOCAL_POSTGRES !== "1" || process.env.VERCEL) notFound();
  return <main>
    <Link href="/">← Kthehu te lista</Link>
    <h1>Vendtakimi në RideShare</h1>
    <p>Udhëtim fiktiv për prova: Dritoni · Ferizaj → AAB · Ora: 08:15.</p>
    <VendtakimiDemo />
  </main>;
}
