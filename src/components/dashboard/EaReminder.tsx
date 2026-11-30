"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bot, X } from "lucide-react";

const KEY = "tj-ea-reminder-dismissed";
const today = () => new Date().toISOString().slice(0, 10);

/** Banner pengingat: akun EA yang laporan MT5-nya belum diunggah 7 hari atau lebih. Bisa ditutup untuk hari ini. */
export default function EaReminder() {
  const [stale, setStale] = useState<{ id: string; name: string; days: number | null }[]>([]);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(localStorage.getItem(KEY) === today()); } catch { setHidden(false); }
    fetch("/api/ea/stale").then((r) => (r.ok ? r.json() : null)).then((d) => d && setStale(d.stale ?? [])).catch(() => {});
  }, []);
  if (hidden || stale.length === 0) return null;
  const names = stale.slice(0, 3).map((s) => `${s.name} (${s.days === null ? "belum ada data" : `${s.days} hari`})`).join(", ") + (stale.length > 3 ? ` +${stale.length - 3} lagi` : "");
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 md:px-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-700 dark:text-[#facc15]"><Bot className="h-[18px] w-[18px]" /></span>
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug"><b className="text-amber-800 dark:text-[#fde68a]">{stale.length} akun EA perlu diperbarui.</b> <span className="text-muted-foreground dark:text-[#c3cbf0]">{names}. Unggah laporan MT5 terbaru.</span></p>
      <Link href="/ea-tracker" className="h-9 shrink-0 rounded-xl border border-amber-400/50 px-4 text-[13px] font-bold leading-9 text-amber-800 transition-colors hover:bg-amber-400/15 dark:text-[#fde68a]">Buka EA Tracker</Link>
      <button type="button" aria-label="Tutup pengingat" onClick={() => { try { localStorage.setItem(KEY, today()); } catch {} setHidden(true); }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-white/10 hover:text-foreground"><X className="h-4 w-4" /></button>
    </div>
  );
}
