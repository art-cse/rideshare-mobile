import Link from "next/link";
import VendtakimiDemo from "./VendtakimiDemo";

export default function Java08Test() {
  return <main>
    <Link href="/" prefetch={false}>← Kthehu te lista</Link>
    <h1>Vendtakimi në RideShare</h1>
    <p>Udhëtim fiktiv për prova: Dritoni · Ferizaj → AAB · Ora: 08:15.</p>
    <VendtakimiDemo />
  </main>;
}
