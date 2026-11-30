"use client";
import { useEffect, useState } from "react";
import { cn, formatCurrency, formatR } from "@/lib/utils";
import { CAP, H2, LABEL, LOSS, PANEL, WIN } from "@/lib/theme";
import { HoverTip } from "@/components/ui/HoverTip";

export default function AdvancedSection({ accountId, currency }: { accountId: string; currency: string }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    setD(null);
    fetch(`/api/analytics/advanced?accountId=${accountId}`).then((r) => (r.ok ? r.json() : null)).then((j) => live && setD(j)).catch(() => {});
    return () => { live = false; };
  }, [accountId]);
  if (!d || d.sample === 0) return null;

  const st = d.streak, al = d.afterLoss;
  const maxN = Math.max(1, ...d.hold.map((h: any) => Math.abs(h.net)));
  const tile = (label: string, value: string, sub: string, cls = "") => (
    <div className="flex flex-col gap-1.5 rounded-xl bg-secondary/40 p-4 dark:bg-white/[0.04]"><span className={LABEL}>{label}</span><b className={cn("font-mono text-[22px] tabular-nums", cls)}>{value}</b><span className={CAP}>{sub}</span></div>
  );
  const diff = al.winRate !== null && al.otherWinRate !== null ? al.winRate - al.otherWinRate : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cn(PANEL, "flex flex-col gap-4 p-[22px]")}>
          <div><h2 className={H2}>Expectancy &amp; streak</h2><p className={cn(CAP, "mt-1")}>Rata-rata R per trade dan rekor beruntun, dari {d.sample} trade tertutup</p></div>
          <div className="grid grid-cols-2 gap-3">
            <HoverTip block title="Expectancy (R)" rows={[{ label: "Total R", value: formatR(d.r.total) }, { label: "Trade ber-R", value: `${d.r.n} dari ${d.sample}` }]} note="Rata-rata R-multiple per trade. Di atas 0 berarti sistemmu menghasilkan.">
              {tile("Expectancy", d.r.expectancy === null ? "—" : formatR(d.r.expectancy), "per trade", d.r.expectancy === null ? "" : d.r.expectancy > 0 ? WIN : LOSS)}
            </HoverTip>
            {tile("Streak saat ini", st.current ? `${st.current.len}${st.current.type === "win" ? "W" : "L"}` : "—", st.current ? (st.current.type === "win" ? "menang beruntun" : "kalah beruntun") : "belum ada", st.current ? (st.current.type === "win" ? WIN : LOSS) : "")}
            {tile("Menang terpanjang", `${st.maxWin}`, "trade beruntun", WIN)}
            {tile("Kalah terpanjang", `${st.maxLoss}`, st.lossStreaks3 > 0 ? `${st.lossStreaks3}× mencapai 3 kalah beruntun` : "tidak pernah 3 kalah beruntun", LOSS)}
          </div>
        </div>

        <div className={cn(PANEL, "flex flex-col gap-4 p-[22px]")}>
          <div><h2 className={H2}>Setelah rugi</h2><p className={cn(CAP, "mt-1")}>Apakah trade berikutnya setelah loss lebih buruk? Ini penanda revenge trade.</p></div>
          {al.n === 0 ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">Belum cukup data.</p> : (
            <>
              <div className="grid grid-cols-2 gap-3">
                {tile("Setelah loss", al.winRate === null ? "—" : `${al.winRate}%`, `win rate · ${al.n} trade`, al.winRate !== null && al.winRate < 50 ? LOSS : "")}
                {tile("Setelah win/awal", al.otherWinRate === null ? "—" : `${al.otherWinRate}%`, `win rate · ${al.otherN} trade`)}
              </div>
              <p className="rounded-xl border border-[#7a8cff]/20 bg-[#4f6bff]/[0.07] px-4 py-3 text-[13px] leading-relaxed text-foreground/85 dark:text-[#c3cbf0]">
                {diff === null ? "Belum cukup data untuk membandingkan." : diff <= -8 ? `Trade setelah rugi menang ${Math.abs(diff)} poin lebih jarang. Coba jeda sebentar setelah loss sebelum entry lagi.` : diff >= 8 ? `Kamu justru lebih tajam setelah rugi (+${diff} poin). Pertahankan caramu bangkit.` : "Hasil setelah rugi mirip dengan biasanya. Tidak ada tanda revenge trade yang kuat."}
                {al.avg !== null && al.otherAvg !== null ? ` Rata-rata P&L: ${formatCurrency(al.avg, currency)} setelah loss, ${formatCurrency(al.otherAvg, currency)} lainnya.` : ""}
              </p>
            </>
          )}
        </div>
      </div>

      <div className={cn(PANEL, "flex flex-col gap-4 p-[22px]")}>
        <div><h2 className={H2}>Durasi hold vs hasil</h2><p className={cn(CAP, "mt-1")}>Berapa lama kamu menahan posisi dan hasilnya. Cari rentang yang paling cocok denganmu.</p></div>
        <div className="flex flex-col gap-3">
          {d.hold.map((h: any) => (
            <HoverTip key={h.key} block side="top" title={h.label} rows={[{ label: "Trade", value: String(h.n) }, { label: "Win rate", value: h.winRate === null ? "—" : `${h.winRate}%` }, { label: "P&L", value: formatCurrency(h.net, currency), tone: h.net >= 0 ? "win" : "loss" }, { label: "Rata-rata R", value: h.avgR === null ? "—" : formatR(h.avgR) }]}>
              <div className="flex items-center gap-3 text-[13px]">
                <span className="w-[130px] shrink-0 font-bold">{h.label}</span>
                <div className="relative h-2.5 min-w-0 flex-1 rounded-full bg-secondary dark:bg-white/[0.07]">
                  <div className="absolute -bottom-[3px] -top-[3px] left-1/2 w-px bg-[#a5b4ff]/40" />
                  {h.n > 0 && <div className={cn("absolute bottom-0 top-0", h.net >= 0 ? "left-1/2 rounded-r-full bg-gradient-to-r from-[#16a34a] to-[#4ade80]" : "right-1/2 rounded-l-full bg-gradient-to-l from-[#dc2626] to-[#f87171]")} style={{ width: `${Math.max(2, (Math.abs(h.net) / maxN) * 50)}%` }} />}
                </div>
                <span className="w-12 shrink-0 text-right text-xs text-muted-foreground dark:text-[#8a94c4]">{h.n} trade</span>
                <span className="w-12 shrink-0 text-right font-mono text-xs">{h.winRate === null ? "—" : `${h.winRate}%`}</span>
                <b className={cn("w-[116px] shrink-0 text-right font-mono text-[12.5px] tabular-nums", h.n === 0 ? "text-muted-foreground/60" : h.net >= 0 ? WIN : LOSS)}>{h.n ? formatCurrency(h.net, currency) : "—"}</b>
              </div>
            </HoverTip>
          ))}
        </div>
      </div>
    </div>
  );
}
