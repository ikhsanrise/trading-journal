"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowRight, Check, Loader2, NotebookPen } from "lucide-react";
import { Modal } from "@/components/ea/Modal";
import { cn, formatCurrency } from "@/lib/utils";
import { BTN_PRIMARY } from "@/lib/theme";

const MAX_ROWS = 5;
const price = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 5 });

type Props = {
  date: string; // yyyy-MM-dd
  entry: { pnl: number; tradeCount: number };
  currency?: string;
  accountId?: string;
  onClose: () => void;
  onNoteSaved?: () => void;
};

export default function DayDetailModal({ date, entry, currency, accountId, onClose, onNoteSaved }: Props) {
  const [trades, setTrades] = useState<any[] | null>(null);
  const [total, setTotal] = useState(entry.tradeCount);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState("");
  const [noteLoaded, setNoteLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const noteRef = useRef(note), savedRef = useRef(saved);
  noteRef.current = note; savedRef.current = saved;

  // trade pada hari itu (dikelompokkan per tanggal keluar, sama seperti kalender)
  useEffect(() => {
    let live = true;
    const qs = new URLSearchParams({ from: date, to: date, dateBy: "exit", pageSize: String(MAX_ROWS), page: "1" });
    if (accountId) qs.set("accountId", accountId);
    fetch(`/api/trades?${qs}`)
      .then((r) => r.json())
      .then((d) => { if (!live) return; setTrades(d.trades ?? []); if (typeof d.total === "number") setTotal(d.total); })
      .catch(() => live && setTrades([]));
    return () => { live = false; };
  }, [date, accountId]);

  useEffect(() => {
    let live = true;
    fetch(`/api/day-notes?date=${date}`)
      .then((r) => r.json())
      .then((d) => { if (!live) return; setNote(d.note ?? ""); setSaved(d.note ?? ""); setNoteLoaded(true); })
      .catch(() => live && setNoteLoaded(true));
    return () => { live = false; };
  }, [date]);

  async function save(text = noteRef.current) {
    if (text.trim() === savedRef.current.trim()) return;
    setSaving(true);
    try {
      const r = await fetch("/api/day-notes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, note: text }) });
      if (r.ok) {
        setSaved(text.trim()); savedRef.current = text.trim();
        setJustSaved(true); setTimeout(() => setJustSaved(false), 1800);
        onNoteSaved?.();
      }
    } finally { setSaving(false); }
  }

  // catatan yang belum disimpan ikut tersimpan saat popup ditutup
  const close = () => { if (noteLoaded && noteRef.current.trim() !== savedRef.current.trim()) save(noteRef.current); onClose(); };

  const dirty = noteLoaded && note.trim() !== saved.trim();
  const dateObj = new Date(date + "T00:00:00");
  const q = new URLSearchParams({ from: date, to: date, dateBy: "exit" });
  if (accountId) q.set("accountId", accountId);
  const shown = trades ?? [];

  return (
    <Modal title={format(dateObj, "EEEE, d MMMM yyyy")} subtitle="Trading day" onClose={close}>
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-secondary/50 p-3 dark:bg-white/[0.04]">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]">Net P&amp;L</span>
            <div className={cn("mt-1 font-mono text-[15px] font-bold tabular-nums", entry.pnl > 0 ? "text-emerald-600 dark:text-[#4ade80]" : entry.pnl < 0 ? "text-red-600 dark:text-[#f87171]" : "")}>{formatCurrency(entry.pnl, currency ?? "USD")}</div>
          </div>
          <div className="rounded-xl bg-secondary/50 p-3 dark:bg-white/[0.04]">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]">Trades</span>
            <div className="mt-1 font-mono text-[15px] font-bold tabular-nums">{total}</div>
          </div>
          <div className={cn("flex items-center justify-center rounded-xl p-3 text-center text-xs font-bold", entry.pnl > 0 ? "bg-emerald-400/10 text-emerald-700 dark:text-[#4ade80]" : entry.pnl < 0 ? "bg-red-400/10 text-red-700 dark:text-[#f87171]" : "bg-secondary/50 text-muted-foreground")}>
            {entry.pnl > 0 ? "✓ Profitable Day" : entry.pnl < 0 ? "✗ Loss Day" : "Break Even"}
          </div>
        </div>

        <div className="flex flex-col">
          <span className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]">Trades</span>
          {trades === null && [0, 1].map((i) => <div key={i} className="my-1 h-14 animate-pulse rounded-xl bg-secondary/50" />)}
          {trades !== null && shown.length === 0 && <p className="py-3 text-sm text-muted-foreground dark:text-[#8a94c4]">No trade details found for this day.</p>}
          {shown.map((t) => {
            const pnl = t.pnl ?? 0;
            const long = t.direction === "long";
            return (
              <div key={t.id} className="flex items-center gap-3 border-t border-border/60 py-3 dark:border-[#7a8cff]/12">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <b className="truncate text-[13.5px]">{t.symbol}</b>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase", long ? "bg-emerald-400/15 text-emerald-700 dark:text-[#4ade80]" : "bg-red-400/15 text-red-700 dark:text-[#f87171]")}>{long ? "Long" : "Short"}</span>
                    <span className="font-mono text-[11px] text-muted-foreground dark:text-[#8a94c4]">{t.lotSize} lot</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11.5px] text-muted-foreground dark:text-[#8a94c4]">
                    <span>Entry <b className="font-semibold text-foreground/90 dark:text-[#e8ecff]">{price(t.entryPrice)}</b></span>
                    <span>SL <b className="font-semibold text-red-600 dark:text-[#f87171]">{price(t.stopLoss)}</b></span>
                    <span>TP <b className="font-semibold text-emerald-600 dark:text-[#4ade80]">{price(t.takeProfit)}</b></span>
                  </div>
                </div>
                <b className={cn("shrink-0 font-mono text-[13.5px] tabular-nums", pnl > 0 ? "text-emerald-600 dark:text-[#4ade80]" : pnl < 0 ? "text-red-600 dark:text-[#f87171]" : "")}>{formatCurrency(pnl, currency ?? "USD")}</b>
              </div>
            );
          })}
          {total > shown.length && shown.length > 0 && (
            <Link href={`/trades?${q}`} onClick={() => { if (dirty) save(); }} className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#7a8cff]/30 bg-[#4f6bff]/10 text-sm font-bold text-[#3b57e8] transition-colors hover:bg-[#4f6bff]/20 dark:text-[#9db0ff]">
              View all {total} trades <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="day-note" className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]"><NotebookPen className="h-3.5 w-3.5" />Notes</label>
          <textarea id="day-note" value={note} disabled={!noteLoaded} maxLength={4000} rows={4}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") save(); }}
            placeholder="Catatan hari ini: kondisi market, emosi, evaluasi, pelajaran..."
            className="w-full resize-y rounded-xl border border-border bg-secondary/40 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-[#4f6bff] focus:ring-2 focus:ring-[#4f6bff]/30 dark:border-[#7a8cff]/30 dark:bg-white/5" />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{justSaved ? "Saved" : dirty ? "Belum disimpan, otomatis tersimpan saat ditutup" : saved ? "Tersimpan" : "Ctrl/⌘ + Enter untuk simpan"}</span>
            <button type="button" onClick={() => save()} disabled={!dirty || saving} className={cn("inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40", BTN_PRIMARY)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : justSaved ? <Check className="h-4 w-4" /> : null}{saving ? "Saving..." : justSaved ? "Saved" : "Save note"}
            </button>
          </div>
        </div>

        <button type="button" onClick={close} className="h-11 rounded-xl border border-border text-sm font-bold transition-colors hover:bg-secondary/60 dark:border-[#7a8cff]/30 dark:bg-white/[0.04]">Close</button>
      </div>
    </Modal>
  );
}
