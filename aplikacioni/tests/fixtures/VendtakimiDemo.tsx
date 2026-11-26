"use client";

import { useState } from "react";
import VendndodhjaKerkeses from "@/components/VendndodhjaKerkeses";

export default function VendtakimiDemo() {
  const [draft, setDraft] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [error, setError] = useState("");
  return <section className="meeting-point">
    <h2>Zgjidh vendtakimin tënd</h2>
    <form onSubmit={event => {
      event.preventDefault();
      const point = draft.trim();
      if (!point) {
        setError("Shkruaj një vendtakim përpara konfirmimit.");
        return;
      }
      setConfirmed(point);
      setError("");
    }}>
      <label htmlFor="meeting-demo">Shkruaj vendtakimin</label>
      <input id="meeting-demo" data-testid="meeting-input" value={draft} autoComplete="off"
        aria-invalid={Boolean(error)} onChange={event => setDraft(event.target.value)} />
      <button type="submit" data-testid="confirm-meeting">Konfirmo në telefon</button>
      <p data-testid="meeting-error" role="alert">{error}</p>
      <p>Vendtakimi i konfirmuar: <strong data-testid="confirmed-meeting">{confirmed}</strong></p>
    </form>
    <VendndodhjaKerkeses />
  </section>;
}
