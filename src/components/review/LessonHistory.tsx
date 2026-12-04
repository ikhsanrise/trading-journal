"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { CAP, H2, LOSS, PANEL, WIN } from "@/lib/theme";
import { FIELD } from "@/components/ea/Modal";

type Item = { key: string; from: string; to: string; lesson: string; goals: { text: string; done: boolean }[]; notes: { date: string; note: string }[]; pnl: number | null; count: number | null };
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { timeZone: "UTC", ...o });
const STEP = 6;

/** Jurnal pelajaran: pelajaran dan fokus dari periode-periode sebelumnya, terbaru di atas, tanpa perlu pindah minggu. */
export default function LessonHistory({ accountId, mode, currentKey, reloadKey, onOpen }: { accountId: string; mode: "week" | "month"; currentKey: string; reloadKey?: number; onOpen: (key: string) => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(STEP);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const W = mode === "month" ? "bulan" : "minggu";

  useEffect(() => {
    if (!accountId) return;
    let live = true;
    setItems(null); setShown(STEP);
    fetch(`/api/weekly-reviews/history?kind=${mode}&current=${currentKey}&accountId=${accountId}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j) => { if (live) { setItems(j.items ?? []); setCurrency(j.currency ?? "USD"); } })
      .catch(() => live && setItems([]));
    return () => { live = false; };
  }, [accountId, mode, currentKey, reloadKey]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!items) return [];
    return t ? items.filter((i) => i.lesson.toLowerCase().includes(t) || i.goals.some((g) => g.text.toLowerCase().includes(t)) || i.notes.some((n) => n.note.toLowerCase().includes(t))) : items;
  }, [items, q]);

  const label = (i: Item) => (mode === "month" ? fmt(i.from, { month: "long", year: "numeric" }) : `${fmt(i.from, { day: "numeric", month: "short" })} – ${fmt(i.to, { day: "numeric", month: "short", year: "numeric" })}`);

  return (
    <div className={cn(PANEL, "flex flex-col gap-4 p-[22px]")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className={H2}>Jurnal pelajaran</h2><p className={cn(CAP, "mt-1")}>Pelajaran, fokus, dan catatan harian dari {W}-{W} sebelumnya. Baca ulang sebelum mulai trading.</p></div>
        {items && items.length > 3 && (
          <div className="relative w-full sm:w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-[#8a94c4]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setShown(STEP); }} placeholder="Cari kata, mis. FOMO" aria-label="Cari di jurnal pelajaran" className={cn(FIELD, "h-10 pl-9 text-[13px]")} />
          </div>
        )}
      </div>

      {items === null ? <div className="h-24 animate-pulse rounded-xl bg-secondary/50" /> : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#7a8cff]/30 px-4 py-6 text-center text-sm text-muted-foreground dark:text-[#8a94c4]">Belum ada catatan dari {W} sebelumnya. Pelajaran, fokus, dan catatan harian yang kamu tulis akan muncul di sini.</p>
      ) : list.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground dark:text-[#8a94c4]">Tidak ada yang cocok dengan "{q}".</p>
      ) : (
        <ol className="relative flex flex-col gap-3 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[#7a8cff]/25">
          {list.slice(0, shown).map((i) => {
            const long = i.lesson.length > 220;
            const ex = !!open[i.key];
            return (
              <li key={i.key} className="relative pl-7">
                <span className="absolute left-0 top-[18px] h-[11px] w-[11px] rounded-full border-2 border-[#9db0ff] bg-[#0c1330]" aria-hidden />
                <div className="flex flex-col gap-2.5 rounded-xl border border-[#7a8cff]/15 bg-secondary/30 p-4 dark:bg-white/[0.03]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <b className="text-[13.5px]">{label(i)}</b>
                      {i.pnl !== null && i.count ? <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold", i.pnl >= 0 ? "bg-emerald-400/12 " + WIN : "bg-red-400/12 " + LOSS)}>{i.pnl > 0 ? "+" : ""}{formatCurrency(i.pnl, currency)} · {i.count} trade</span> : null}
                    </div>
                    <button type="button" onClick={() => onOpen(i.key)} className="text-[12.5px] font-bold text-[#3b57e8] hover:underline dark:text-[#9db0ff]">Buka {W} ini</button>
                  </div>
                  {i.lesson && (
                    <>
                      <p className={cn("whitespace-pre-wrap text-[13.5px] leading-relaxed text-foreground/90 dark:text-[#d6dcff]", long && !ex && "line-clamp-3")}>{i.lesson}</p>
                      {long && <button type="button" onClick={() => setOpen({ ...open, [i.key]: !ex })} className="w-fit text-xs font-bold text-muted-foreground hover:text-foreground dark:text-[#8a94c4]">{ex ? "Ringkas" : "Selengkapnya"}</button>}
                    </>
                  )}
                  {i.notes.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-lg bg-black/15 px-3.5 py-3 dark:bg-white/[0.04]">
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]">Catatan harian</span>
                      {(ex ? i.notes : i.notes.slice(0, 3)).map((n) => (
                        <p key={n.date} className="flex gap-3 text-[13px] leading-relaxed text-foreground/90 dark:text-[#d6dcff]"><span className="shrink-0 font-mono text-[12px] font-bold text-[#3b57e8] dark:text-[#9db0ff]">{fmt(n.date, { weekday: "short", day: "numeric", month: "short" })}</span><span className="whitespace-pre-wrap">{n.note}</span></p>
                      ))}
                      {!ex && i.notes.length > 3 && <button type="button" onClick={() => setOpen({ ...open, [i.key]: true })} className="w-fit text-xs font-bold text-muted-foreground hover:text-foreground dark:text-[#8a94c4]">+{i.notes.length - 3} catatan lagi</button>}
                    </div>
                  )}
                  {i.goals.length > 0 && (
                    <ul className="flex flex-wrap gap-2" aria-label="Fokus">
                      {i.goals.map((g, gi) => (
                        <li key={gi} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold", g.done ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-700 dark:text-[#86efac]" : "border-[#7a8cff]/25 text-muted-foreground dark:text-[#aab3df]")}>
                          {g.done && <Check className="h-3 w-3" strokeWidth={3} />}<span className={cn(g.done && "line-through decoration-emerald-400/50")}>{g.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {list.length > shown && <button type="button" onClick={() => setShown((n) => n + STEP)} className="h-10 self-center rounded-xl border border-[#7a8cff]/30 px-5 text-[13px] font-bold text-[#3b57e8] transition-colors hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]">Tampilkan lebih banyak ({list.length - shown})</button>}
    </div>
  );
}
