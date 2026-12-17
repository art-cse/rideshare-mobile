"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { startPolling } from "@/lib/polling";
import { njoftimLexuar, type HistoriaNjoftimeve, type Njoftim } from "@/lib/njoftimet-types";
import styles from "./Njoftimet.module.css";

type Gjendja = {
  historia?: HistoriaNjoftimeve | null;
  stale: boolean;
  verifying: boolean;
};
const NjoftimetContext = createContext<Gjendja>({ stale: false, verifying: true });
export const useNjoftimet = () => useContext(NjoftimetContext);

const date = new Intl.DateTimeFormat("sq-AL", { dateStyle: "medium", timeStyle: "short" });
const njoftimHref = (n: Njoftim) => `/njoftimet/${n.id}`;
const titulli = "Shoferi e pranoi kërkesën tënde";

export default function Njoftimet({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const active = path !== "/java-08-test";
  const [state, setState] = useState<Gjendja>({ stale: false, verifying: true });
  const [toast, setToast] = useState<Njoftim[]>([]);
  const seen = useRef<{ user: string; ids: Set<string> } | null>(null);
  const polling = useRef<ReturnType<typeof startPolling<HistoriaNjoftimeve | null>> | null>(null);
  const previousPath = useRef(path);

  useEffect(() => {
    if (!active) return;
    const poll = startPolling<HistoriaNjoftimeve | null>({
      read: async signal => {
        if (!navigator.onLine) throw new Error("offline");
        const response = await fetch("/api/njoftimet", { signal, cache: "no-store" });
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("njoftimet");
        return await response.json() as HistoriaNjoftimeve;
      },
      receive: historia => {
        const previous = seen.current;
        if (!historia || previous?.user !== historia.perdoruesi) {
          seen.current = historia ? { user: historia.perdoruesi, ids: new Set(historia.njoftimet.map(n => n.id)) } : null;
          setToast([]);
        } else {
          const incoming = historia.njoftimet.filter(n => !n.read_at && !previous.ids.has(n.id));
          for (const n of historia.njoftimet) previous.ids.add(n.id);
          if (incoming.length) setToast(current => [...incoming, ...current]);
        }
        setState({ historia, stale: false, verifying: false });
      },
      failed: () => setState(current => ({ ...current, stale: true })),
    });
    polling.current = poll;
    const refresh = () => poll.invalidate();
    const offline = () => {
      setState(current => ({ ...current, stale: true }));
      poll.invalidate();
    };
    const hideAndRefresh = () => {
      setState(current => ({ ...current, verifying: true }));
      setToast([]);
      poll.invalidate();
    };
    const sessionChange = (event: StorageEvent) => {
      if (event.key === "nextauth.message" || event.key === null) hideAndRefresh();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) hideAndRefresh();
    };
    window.addEventListener("storage", sessionChange);
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener(njoftimLexuar, refresh);
    return () => {
      poll.stop();
      polling.current = null;
      window.removeEventListener("storage", sessionChange);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener(njoftimLexuar, refresh);
    };
  }, [active]);

  useEffect(() => {
    if (previousPath.current !== path) polling.current?.refresh();
    previousPath.current = path;
  }, [path]);

  useEffect(() => {
    if (!toast.length) return;
    const timer = window.setTimeout(() => setToast([]), 7000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const historia = active && !state.verifying ? state.historia : undefined;
  const unread = historia?.njoftimet.filter(n => !n.read_at).length ?? 0;
  return <NjoftimetContext.Provider value={{ ...state, historia }}>
    {/* Java 13: the bell arrives after the client reads the session, so its 44px row is
        reserved from the first paint; otherwise the page content shifts down (CLS). */}
    {active && <div className={styles.slot}>{historia && <header className={styles.header}>
      <Link className={styles.bell} href="/njoftimet" prefetch={false}
        aria-label={`Njoftimet · ${unread} të palexuara`}
        aria-current={path === "/njoftimet" ? "page" : undefined}>
        <span aria-hidden="true">🔔</span> Njoftimet <span data-testid="unread-count" className={styles.count}>{unread}</span>
      </Link>
    </header>}</div>}
    {children}
    {historia && <div className={styles.toasts}>
      {toast.length > 0 && <aside className={styles.toast} data-testid="notification-toast">
        <p role="status">{toast.length === 1 ? titulli : `${toast.length} njoftime të reja për kërkesat e tua`}</p>
        {!state.stale && (toast.length === 1 ?
          <Link href={njoftimHref(toast[0])} prefetch={false}>Hap kërkesën K-{toast[0].kerkesa_id}</Link> :
          <Link href="/njoftimet" prefetch={false}>Hap njoftimet</Link>)}
        <button type="button" onClick={() => setToast([])}>Mbyll</button>
      </aside>}
    </div>}
  </NjoftimetContext.Provider>;
}

export function HistoriaNjoftimeveView() {
  const { historia, stale, verifying } = useNjoftimet();
  return <main>
    <Link href="/panel">Kthehu te paneli</Link>
    <h1>Njoftimet</h1>
    {stale && <p role="alert">Po rilidhemi. Njoftimet e shfaqura mund të jenë të vjetra.</p>}
    {!stale && (verifying || historia === undefined) && <p role="status">Po lexojmë njoftimet…</p>}
    {historia === null && <Link href="/panel">Hyr për të parë njoftimet</Link>}
    {historia && (historia.njoftimet.length === 0 ? <p>Ende pa njoftime.</p> :
      <ul className={styles.history}>{historia.njoftimet.map(n =>
        <li className={styles.item} key={n.id} data-notification-id={n.id}>
          <p><strong>{titulli}</strong></p>
          <p>N-{n.id} · {n.read_at ? "I lexuar" : "I palexuar"} · <time dateTime={new Date(n.created_at).toISOString()}>{date.format(new Date(n.created_at))}</time></p>
          <p>Kërkesa K-{n.kerkesa_id} · Udhëtimi {n.udhetimi_id}</p>
          {stale ? <span>Hapja kërkon lidhje me serverin.</span> :
            <Link href={njoftimHref(n)} prefetch={false}>Hap kërkesën K-{n.kerkesa_id}</Link>}
        </li>)}</ul>)}
  </main>;
}
