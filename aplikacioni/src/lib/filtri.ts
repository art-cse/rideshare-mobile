type MeNisje = { nisja: string };
const celesi = (qyteti: string) => qyteti.trim().toLocaleLowerCase("sq");

// Qytetet e nisjes pa përsëritje; shkronjat e mëdha/të vogla dhe hapësirat nuk krijojnë zgjedhje të dyfishta.
export function qytetetENisjes(udhetimet: MeNisje[]): string[] {
  const qytetet = new Map<string, string>();
  for (const { nisja } of udhetimet) if (!qytetet.has(celesi(nisja))) qytetet.set(celesi(nisja), nisja.trim());
  return [...qytetet.values()].sort((a, b) => a.localeCompare(b, "sq"));
}

export function filtroSipasNisjes<T extends MeNisje>(udhetimet: T[], nisja: string): T[] {
  return nisja.trim() ? udhetimet.filter(u => celesi(u.nisja) === celesi(nisja)) : udhetimet;
}
