"use client";

import { useId, useState } from "react";
import { koordinataTeVlefshme, lidhjaGoogleMaps, type Koordinata } from "@/lib/harta";

type Gjendja = "idle" | "loading" | "success" | "denied" | "timeout" | "unavailable";

const mesazhet: Record<Gjendja, string> = {
  idle: "Vendndodhja kërkohet vetëm kur shtyp butonin.",
  loading: "Po kërkojmë vendndodhjen…",
  success: "Pozicioni u mor.",
  denied: "Leja u refuzua. Shkruaj vendtakimin vetë.",
  timeout: "Koha mbaroi. Provo sërish ose shkruaj vendtakimin vetë.",
  unavailable: "Pozicioni nuk është i disponueshëm. Provo sërish ose shkruaj vendtakimin vetë.",
};

export default function VendndodhjaKerkeses({ onLocationChange }: { onLocationChange?: (value: Koordinata | null) => void }) {
  const id = useId();
  const [gjendja, setGjendja] = useState<Gjendja>("idle");
  const [saktesia, setSaktesia] = useState<number | null>(null);
  const [koordinatat, setKoordinatat] = useState<{ latitude: number; longitude: number } | null>(null);
  const [paMbeshtetje, setPaMbeshtetje] = useState(false);

  function lexoVendndodhjen() {
    setSaktesia(null);
    setKoordinatat(null);
    onLocationChange?.(null);
    setPaMbeshtetje(false);
    if (!navigator.geolocation) {
      setPaMbeshtetje(true);
      setGjendja("unavailable");
      return;
    }
    setGjendja("loading");
    try {
      navigator.geolocation.getCurrentPosition(
        position => {
          // Asnjë dërgim këtu: formulari real i përfshin vetëm pas submit-it.
          setSaktesia(position.coords.accuracy);
          const { latitude, longitude } = position.coords;
          if (koordinataTeVlefshme(latitude, longitude)) {
            setKoordinatat({ latitude, longitude });
            onLocationChange?.({ latitude, longitude });
          }
          setGjendja("success");
        },
        error => {
          setGjendja(error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable");
        },
        { timeout: 10000 },
      );
    } catch {
      setGjendja("unavailable");
    }
  }

  return <section aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`}>Vendndodhja në hartë (opsionale)</h3>
    <button type="button" data-testid="locate-me" disabled={gjendja === "loading"} onClick={lexoVendndodhjen}>
      Përdor vendndodhjen time
    </button>
    <p data-testid="location-status" data-state={gjendja} role="status">
      {paMbeshtetje ? "Ky shfletues nuk e mbështet vendndodhjen. Shkruaj vendtakimin vetë." : mesazhet[gjendja]}
    </p>
    <p data-testid="location-accuracy" aria-live="polite">{saktesia !== null ? `Saktësia: ${saktesia} m` : ""}</p>
    <div data-testid="location-coordinates" aria-live="polite">
      {koordinatat && <>
        <a href={lidhjaGoogleMaps(koordinatat)} target="_blank" rel="noopener noreferrer">Hap vendndodhjen në Google Maps</a>
        <p>Google Maps hapet vetëm kur shtyp lidhjen.</p>
      </>}
    </div>
  </section>;
}
