import "server-only";
import { getSql } from "./db";
import { profiliIm } from "./lejet";
import type { Kerkese } from "./kerkesat";
import type { HistoriaNjoftimeve, Njoftim } from "./njoftimet-types";

export function njoftimIdVlen(id: unknown): id is string {
  return typeof id === "string" && /^[1-9]\d{0,18}$/.test(id) &&
    BigInt(id) <= BigInt("9223372036854775807");
}

export async function lexoNjoftimet(): Promise<HistoriaNjoftimeve | null> {
  const p = await profiliIm();
  if (!p) return null;
  const rows = await getSql()`
    SELECT n.id::text, n.kerkesa_id::text, k.udhetimi_id, n.lloji,
      n.created_at::text, n.read_at::text
    FROM public.njoftimet n
    JOIN public.kerkesat k ON k.id = n.kerkesa_id AND k.udhetari_id = n.marresi_id
    WHERE n.marresi_id = ${p.id} AND public.rideshare_identity(n.marresi_id)
    ORDER BY n.id DESC`;
  return { perdoruesi: p.id, njoftimet: rows as Njoftim[] };
}

export async function hapNjoftimin(id: string) {
  const p = await profiliIm();
  if (!p) return { status: "hyr" } as const;
  const [row] = await getSql()`
    SELECT jsonb_build_object(
      'id', k.id::text, 'udhetimi_id', k.udhetimi_id, 'emri', p.emri,
      'nisja', u.nisja, 'destinacioni', u.destinacioni, 'ora', u.ora,
      'vende', k.vende, 'vende_lira', u.vende, 'statusi', k.statusi,
      'krijuar', k.krijuar::text, 'latitude', k.latitude, 'longitude', k.longitude,
      'vendtakimi', to_jsonb(k)->>'vendtakimi'
    ) AS kerkesa, n.read_at::text
    FROM public.njoftimet n
    JOIN public.kerkesat k ON k.id = n.kerkesa_id AND k.udhetari_id = n.marresi_id
    JOIN public.udhetimet u ON u.id = k.udhetimi_id
    JOIN public.profilet p ON p.github_id = n.marresi_id
    WHERE n.id = ${id}::bigint AND n.marresi_id = ${p.id}
      AND public.rideshare_identity(n.marresi_id)`;
  if (!row) return { status: "mungon" } as const;
  return {
    status: "gati", perdoruesi: p.id,
    kerkesa: row.kerkesa as Kerkese, readAt: row.read_at as string | null,
  } as const;
}

export async function shenoNjoftimin(id: string) {
  const p = await profiliIm();
  if (!p) return { status: "hyr" } as const;
  const [row] = await getSql()`
    UPDATE public.njoftimet n
    SET read_at = COALESCE(n.read_at, now())
    FROM public.kerkesat k
    WHERE n.id = ${id}::bigint AND n.marresi_id = ${p.id}
      AND k.id = n.kerkesa_id AND k.udhetari_id = n.marresi_id
      AND public.rideshare_identity(n.marresi_id)
    RETURNING n.read_at::text`;
  return row ? { status: "gati", readAt: row.read_at as string } as const : { status: "mungon" } as const;
}
