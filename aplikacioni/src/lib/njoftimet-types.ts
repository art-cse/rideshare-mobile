export type Njoftim = {
  id: string;
  kerkesa_id: string;
  udhetimi_id: string;
  lloji: "accepted";
  created_at: string;
  read_at: string | null;
};

export type HistoriaNjoftimeve = { perdoruesi: string; njoftimet: Njoftim[] };
export const njoftimLexuar = "rideshare:njoftim-lexuar";
