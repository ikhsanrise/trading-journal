"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import { PANEL, H2, CAP, LABEL, TABS, TAB, TAB_ON } from "@/lib/theme";
import { HoverTip } from "@/components/ui/HoverTip";

const RANGES = [{ id: "1m", label: "1B", days: 30 }, { id: "3m", label: "3B", days: 90 }, { id: "all", label: "Semua", days: 0 }];
const day = (d: Date) => d.toISOString().slice(0, 10);
const scoreColor = (s: number | null) => (s === null ? "text-muted-foreground" : s >= 80 ? "text-emerald-600 dark:text-[#4ade80]" : s >= 60 ? "text-amber-600 dark:text-[#facc15]" : "text-red-600 dark:text-[#f87171]");
const barColor = (s: number | null) => (s === null ? "transparent" : s >= 80 ? "#4ade80" : s >= 60 ? "#facc15" : "#f87171");

export default function DisciplineSection({ accountId, currency }: { accountId?: string; currency?: string }) {
  const [range, setRange] = useState("3m");
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const money = (v: number) => formatCurrency(v, currency ?? "USD");

  useEffect(() => {
    let live = true;
    setLoading(true);
    const r = RANGES.find((x) => x.id === range)!;
    const qs = new URLSearchParams();
    if (accountId) qs.set("accountId", accountId);
    if (r.days) { qs.set("from", day(new Date(Date.now() - r.days * 86400000))); qs.set("to", day(new Date())); }
    fetch(`/api/discipline?${qs}`).then((x) => x.json()).then((j) => { if (live) { setD(j); setLoading(false); } }).catch(() => live && setLoading(false));
    return () => { live = false; };
  }, [range, accountId]);

  const empty = !loading && d && d.reviewed === 0;
  const maxLoss = d ? Math.max(1, ...d.mistakes.map((m: any) => Math.abs(m.loss))) : 1;
  const maxAbsPnl = d ? Math.max(1, Math.abs(d.disciplined.avg ?? 0), Math.abs(d.violating.avg ?? 0)) : 1;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={H2}>Disiplin &amp; Kesalahan</h2>
          <p className={cn(CAP, "mt-1")}>Berapa besar biaya melanggar aturan sendiri{d ? ` · ${d.reviewed} dari ${d.totalClosed} trade sudah direview` : ""}</p>
        </div>
        <div className={TABS}>{RANGES.map((r) => <button key={r.id} type="button" onClick={() => setRange(r.id)} className={cn(TAB, range === r.id && TAB_ON)}>{r.label}</button>)}</div>
      </div>

      {loading && <div className="h-48 animate-pulse rounded-2xl bg-secondary/40" />}

      {empty && (
        <div className={cn(PANEL, "flex flex-col items-center gap-2 p-8 text-center")}>
          <b className="text-base">Belum ada trade yang direview</b>
          <p className="max-w-md text-sm text-muted-foreground dark:text-[#8a94c4]">Buka Trade Log, pilih menu titik tiga pada sebuah trade, lalu <b>Review trade</b> untuk mencentang aturan dan memilih tag kesalahan. Analisis muncul di sini setelah ada data.</p>
          <Link href="/trades" className="mt-1 text-sm font-bold text-[#3b57e8] hover:underline dark:text-[#9db0ff]">Buka Trade Log</Link>
        </div>
      )}

      {d && d.reviewed > 0 && !loading && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            <HoverTip block className="h-full" side="bottom" align="left" title="Skor disiplin" rows={[{ label: "Trade berskor", value: String(d.disciplined.n + d.violating.n) }]} note="Rata-rata skor checklist berbobot dari semua trade yang direview.">
              <div className={cn(PANEL, "h-full p-5 flex flex-col gap-2")}><span className={LABEL}>Skor disiplin</span><b className={cn("font-mono text-3xl tracking-[-0.03em]", scoreColor(d.avgScore))}>{d.avgScore === null ? "—" : `${d.avgScore}%`}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">rata-rata checklist berbobot</span></div>
            </HoverTip>
            <div className={cn(PANEL, "h-full p-5 flex flex-col gap-2")}><span className={LABEL}>P&amp;L trade disiplin</span><b className="font-mono text-2xl tracking-[-0.03em] text-emerald-600 dark:text-[#4ade80]">{money(d.disciplined.pnl)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{d.disciplined.n} trade{d.disciplined.avg !== null ? ` · rata-rata ${money(d.disciplined.avg)}` : ""}</span></div>
            <div className={cn(PANEL, "h-full p-5 flex flex-col gap-2")}><span className={LABEL}>P&amp;L trade melanggar</span><b className="font-mono text-2xl tracking-[-0.03em] text-red-600 dark:text-[#f87171]">{money(d.violating.pnl)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{d.violating.n} trade{d.violating.avg !== null ? ` · rata-rata ${money(d.violating.avg)}` : ""}</span></div>
            <div className={cn(PANEL, "h-full p-5 flex flex-col gap-2")}><span className={LABEL}>Biaya kesalahan</span><b className="font-mono text-2xl tracking-[-0.03em]">{money(d.errorLoss)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{d.errorTrades} trade bertag kesalahan</span></div>
          </div>

          <div className="flex flex-wrap gap-4 items-stretch">
            <div className={cn(PANEL, "flex-[1.1_1_380px] min-w-0 p-[22px] flex flex-col gap-4")}>
              <div><h3 className="text-[16px] font-bold">Disiplin vs melanggar</h3><p className={cn(CAP, "mt-1")}>Trade yang mengikuti aturan Wajib dibandingkan yang melanggar</p></div>
              {([["Win rate", d.disciplined.winRate, d.violating.winRate, (v: number) => `${v}%`, 100], ["Rata-rata P&L per trade", d.disciplined.avg, d.violating.avg, money, maxAbsPnl]] as any[]).map(([label, a, b, f, max]) => (
                <div key={label} className="flex flex-col gap-2">
                  <span className="text-[13px] font-bold">{label}</span>
                  {[["Disiplin", a, "from-[#22c55e] to-[#4ade80]", "text-emerald-600 dark:text-[#4ade80]"], ["Melanggar", b, "from-[#dc2626] to-[#f87171]", "text-red-600 dark:text-[#f87171]"]].map(([nm, v, grad, col]: any) => (
                    <div key={nm} className="flex items-center gap-3">
                      <span className="w-[78px] text-[12.5px] text-muted-foreground dark:text-[#c3cbf0]">{nm}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary dark:bg-white/[0.07]"><div className={cn("h-2.5 rounded-full bg-gradient-to-r", grad)} style={{ width: `${v === null ? 0 : Math.max(3, Math.min(100, (Math.abs(v) / max) * 100))}%` }} /></div>
                      <b className={cn("min-w-[84px] text-right font-mono text-[13px]", col)}>{v === null ? "—" : f(v)}</b>
                    </div>
                  ))}
                </div>
              ))}
              {d.violating.n > 0 && d.violating.pnl < 0 && (
                <p className="rounded-xl border border-[#7a8cff]/25 bg-[#4f6bff]/10 px-4 py-3 text-[13px] leading-relaxed text-foreground/90 dark:text-[#dfe4ff]">
                  Tanpa {d.violating.n} trade yang melanggar aturan, hasil periode ini menjadi <b className="text-emerald-600 dark:text-[#4ade80]">{money(d.disciplined.pnl)}</b> dibanding {money(d.disciplined.pnl + d.violating.pnl)} sekarang.
                </p>
              )}
            </div>

            <div className={cn(PANEL, "flex-[1_1_320px] min-w-0 p-[22px] flex flex-col gap-3")}>
              <div><h3 className="text-[16px] font-bold">Skor disiplin per minggu</h3><p className={cn(CAP, "mt-1")}>8 minggu terakhir</p></div>
              <div className="relative flex h-[170px] items-end gap-2 border-b dark:border-[#7a8cff]/20 pt-2">
                <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-emerald-400/40" style={{ bottom: "80%" }} />
                <span className="pointer-events-none absolute right-0 text-[10.5px] font-bold text-emerald-600 dark:text-[#4ade80]" style={{ bottom: "82%" }}>target 80%</span>
                {d.weekly.map((w: any) => (
                  <HoverTip key={w.week} block className="flex-1 h-full flex items-end" side="top" title={`Minggu ${w.week.slice(5)}`} rows={[{ label: "Skor", value: w.score === null ? "tidak ada data" : `${w.score}%` }, { label: "Trade direview", value: String(w.n) }]}>
                    <div className="w-full rounded-t-lg" style={{ height: `${w.score ?? 0}%`, minHeight: w.score === null ? 0 : 3, background: barColor(w.score), opacity: 0.85 }} />
                  </HoverTip>
                ))}
              </div>
              <div className="flex gap-2 text-[10.5px] text-muted-foreground dark:text-[#8a94c4]">{d.weekly.map((w: any) => <span key={w.week} className="flex-1 text-center">{w.week.slice(8)}/{w.week.slice(5, 7)}</span>)}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 items-stretch">
            <div className={cn(PANEL, "flex-[1.1_1_380px] min-w-0 p-[22px] flex flex-col gap-4")}>
              <div><h3 className="text-[16px] font-bold">Kesalahan paling mahal</h3><p className={cn(CAP, "mt-1")}>Urut dari total kerugian terbesar</p></div>
              {d.mistakes.length === 0 ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">Belum ada tag kesalahan yang dipilih.</p> : d.mistakes.slice(0, 7).map((m: any) => (
                <HoverTip key={m.name} block side="top" align="left" title={m.name} rows={[{ label: "Jumlah trade", value: `${m.n}×` }, { label: "Total loss", value: money(m.loss), tone: "loss" }, { label: "Net P&L trade ini", value: money(m.pnl), tone: m.pnl >= 0 ? "win" : "loss" }]}>
                  <div className="flex items-center gap-3.5">
                    <span className="w-[132px] truncate text-[13.5px] font-bold">{m.name}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-secondary dark:bg-white/[0.07]"><div className="h-3 rounded-full bg-gradient-to-r from-[#dc2626] to-[#f87171]" style={{ width: `${Math.max(3, (Math.abs(m.loss) / maxLoss) * 100)}%` }} /></div>
                    <span className="w-8 text-right text-xs text-muted-foreground dark:text-[#8a94c4]">{m.n}×</span>
                    <b className="min-w-[96px] text-right font-mono text-[13px] text-red-600 dark:text-[#f87171]">{money(m.loss)}</b>
                  </div>
                </HoverTip>
              ))}
            </div>
            <div className={cn(PANEL, "flex-[1_1_320px] min-w-0 p-[22px] flex flex-col gap-2")}>
              <div className="mb-1"><h3 className="text-[16px] font-bold">Aturan paling sering dilanggar</h3><p className={cn(CAP, "mt-1")}>Fokus perbaikan berikutnya</p></div>
              {d.rules.length === 0 ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">Tidak ada aturan yang dilanggar.</p> : d.rules.map((r: any, i: number) => (
                <div key={r.title} className="flex items-center gap-3 border-t border-border/60 py-3 dark:border-[#7a8cff]/12">
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold", r.pct >= 30 ? "bg-red-400/18 text-red-600 dark:text-[#f87171]" : "bg-amber-400/16 text-amber-600 dark:text-[#facc15]")}>{i + 1}</span>
                  <span className="flex-1 text-[13.5px] font-semibold">{r.title}</span>
                  <b className={cn("font-mono text-[13px]", r.pct >= 30 ? "text-red-600 dark:text-[#f87171]" : "text-amber-600 dark:text-[#facc15]")}>{r.pct}% dilanggar</b>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
