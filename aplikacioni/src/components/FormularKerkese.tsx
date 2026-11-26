"use client";
import { useState } from "react";
import { dergoKerkesen } from "@/app/kerkesat/actions";
import VendndodhjaKerkeses from "./VendndodhjaKerkeses";
import ButoniVeprimit from "./ButoniVeprimit";
import type { Koordinata } from "@/lib/harta";

export default function FormularKerkese({ id, vende }: { id: string; vende: number }) {
  const [location, setLocation] = useState<Koordinata | null>(null);
  const [share, setShare] = useState(true);
  return <form action={dergoKerkesen}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="latitude" value={share && location ? location.latitude : ""} />
      <input type="hidden" name="longitude" value={share && location ? location.longitude : ""} />
      <label htmlFor="vende">Sa vende kërkon?</label>
      <input id="vende" name="vende" type="number" min="1" max={Math.min(8, vende)} defaultValue="1" required />
      <label htmlFor="vendtakimi">Vendtakimi yt (opsional)</label>
      <input id="vendtakimi" name="vendtakimi" type="text" maxLength={200} />
      <VendndodhjaKerkeses onLocationChange={setLocation} />
      {location ? <label><input className="share-location" type="checkbox" checked={share} onChange={event => setShare(event.target.checked)} />
        Përfshi lidhjen Google Maps për shoferin
      </label> : null}
      <p>Vendtakimi dhe lidhja e hartës, nëse i përfshin, ndahen vetëm me shoferin e udhëtimit.</p>
      <ButoniVeprimit>Dërgo kërkesën</ButoniVeprimit>
    </form>;
}
