// Konstanta dan hitungan bersama untuk fitur review trade (dipakai server dan browser).
export const DEFAULT_MISTAKES = ["Geser SL", "FOMO", "Revenge trade", "Entry terlalu cepat", "Overtrade", "Lot terlalu besar", "Keluar terlalu cepat"];

export type RuleLite = { id: string; title: string; weight: number };
export const WEIGHT_LABEL: Record<number, string> = { 3: "Wajib", 2: "Penting", 1: "Opsional" };

/** Skor berbobot (0-100) dan apakah ada aturan Wajib yang dilanggar. */
export function scoreChecks(rules: RuleLite[], checks: Record<string, boolean>) {
  if (!rules.length) return { score: null as number | null, violated: false };
  let got = 0, all = 0, violated = false;
  for (const r of rules) {
    const w = r.weight >= 1 && r.weight <= 3 ? r.weight : 3;
    all += w;
    if (checks[r.id]) got += w;
    else if (w === 3) violated = true;
  }
  return { score: all ? Math.round((got / all) * 100) : null, violated };
}

export const parseJson = <T,>(s: string | null | undefined, fb: T): T => {
  try { const v = JSON.parse(s ?? ""); return v ?? fb; } catch { return fb; }
};

/** Senin dari tanggal yyyy-MM-dd. */
export function mondayOf(d: string): string {
  const t = new Date(d + "T00:00:00Z");
  const dow = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, 10);
}
export function addDaysStr(d: string, n: number): string {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
