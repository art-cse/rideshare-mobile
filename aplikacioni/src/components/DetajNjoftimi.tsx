"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Kerkese } from "@/lib/kerkesat";
import { njoftimLexuar } from "@/lib/njoftimet-types";
import { ListaKerkesave } from "./PanelKerkesash";
import { useNjoftimet } from "./Njoftimet";

export default function DetajNjoftimi({ id, perdoruesi, kerkesa, readAt }: {
  id: string; perdoruesi: string; kerkesa: Kerkese; readAt: string | null;
}) {
  const { historia, stale } = useNjoftimet();
  const authorized = historia?.perdoruesi === perdoruesi;
  const confirmed = readAt ?? historia?.njoftimet.find(n => n.id === id)?.read_at;
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!authorized || confirmed || saved) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    let mounted = true;
    void (async () => {
      try {
        const response = await fetch("/api/njoftimet", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }), signal: controller.signal,
        });
        if (!response.ok) throw new Error("read");
        const data = await response.json();
        if (typeof data.readAt !== "string") throw new Error("read");
        if (mounted) {
          setSaved(true);
          window.dispatchEvent(new Event(njoftimLexuar));
        }
      } catch {
        if (mounted) setError(true);
      } finally {
        window.clearTimeout(timer);
      }
    })();
    return () => { mounted = false; controller.abort(); window.clearTimeout(timer); };
  }, [id, authorized, confirmed, saved, attempt]);

  return <main>
    <Link href="/njoftimet">Kthehu te njoftimet</Link>
    {authorized ? <>
      <h1>Kërkesa K-{kerkesa.id}</h1>
      <ListaKerkesave kerkesat={[kerkesa]} />
      {confirmed || saved ? <p role="status">Njoftimi N-{id} u shënua si i lexuar.</p> : error ?
        <><p role="alert">Leximi nuk u ruajt. Provo përsëri.</p>
          <button disabled={stale} onClick={() => { setError(false); setAttempt(n => n + 1); }}>Riprovo shënimin</button></> :
        <p role="status">Po ruajmë leximin…</p>}
    </> : <p role="status">{historia === undefined ? "Po verifikojmë sesionin…" : "Hyr në llogarinë e marrësit për të hapur njoftimin."}</p>}
  </main>;
}
