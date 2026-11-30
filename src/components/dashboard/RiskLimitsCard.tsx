"use client";
import { useState } from "react";
import { AlertTriangle, Loader2, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Modal, FIELD, FIELD_LABEL } from "@/components/ea/Modal";
import { cn, formatCurrency } from "@/lib/utils";
import { BTN_PRIMARY, CAP, H2, PANEL } from "@/lib/theme";
import { HoverTip } from "@/components/ui/HoverTip";
import { notifyRiskLimits, useRiskLimits } from "@/lib/useRiskLimits";

const tone = (p: number) => (p >= 100 ? { bar: "from-[#dc2626] to-[#f87171]", txt: "text-red-600 dark:text-[#f87171]", label: "Batas tercapai" } : p >= 70 ? { bar: "from-[#d97706] to-[#facc15]", txt: "text-amber-600 dark:text-[#facc15]", label: "Hampir batas" } : { bar: "from-[#22c55e] to-[#4ade80]", txt: "text-emerald-600 dark:text-[#4ade80]", label: "Aman" });

function Meter({ label, used, max, fmt, tip }: { label: string; used: number; max: number; fmt: (v: number) => string; tip: string }) {
  const pct = max > 0 ? Math.round((used / max) * 100) : 0;
  const t = tone(pct);
  return (
    <HoverTip block title={label} rows={[{ label: "Terpakai", value: fmt(used) }, { label: "Batas", value: fmt(max) }, { label: "Sisa", value: fmt(Math.max(0, max - used)), tone: pct >= 100 ? "loss" : "win" }]} note={tip}>
      <div className="flex flex-col gap-2.5 rounded-xl bg-secondary/40 p-4 dark:bg-white/[0.04]">
        <div className="flex items-center justify-between gap-2"><span className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]">{label}</span><span className={cn("text-[11px] font-extrabold", t.txt)}>{t.label}</span></div>
        <div className="flex items-baseline gap-1.5"><b className={cn("font-mono text-[20px] tabular-nums", pct >= 70 && t.txt)}>{fmt(used)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">dari {fmt(max)}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-secondary dark:bg-white/[0.07]"><div className={cn("h-2 rounded-full bg-gradient-to-r", t.bar)} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 4 : 0, pct))}%` }} /></div>
      </div>
    </HoverTip>
  );
}

function LimitsModal({ accountId, currency, initial, onClose }: { accountId: string; currency: string; initial: { dailyMaxLoss: number | null; weeklyMaxLoss: number | null; dailyMaxTrades: number | null } | null; onClose: () => void }) {
  const [f, setF] = useState({ dailyMaxLoss: String(initial?.dailyMaxLoss ?? ""), weeklyMaxLoss: String(initial?.weeklyMaxLoss ?? ""), dailyMaxTrades: String(initial?.dailyMaxTrades ?? "") });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const num = (v: string) => v.replace(/[^0-9.]/g, "");
  async function save(clear = false) {
    setBusy(true); setErr("");
    try {
      const body = clear ? { accountId } : { accountId, ...f };
      const r = await fetch("/api/risk-limits", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Gagal menyimpan");
      notifyRiskLimits(); onClose();
    } catch (e: any) { setErr(e.message ?? "Gagal menyimpan"); }
    setBusy(false);
  }
  return (
    <Modal title="Batas risiko" subtitle="Dipakai untuk peringatan di dashboard. Kosongkan kolom yang tidak ingin dibatasi." onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5"><span className={FIELD_LABEL}>Maks. loss per hari ({currency})</span><input className={cn(FIELD, "font-mono")} inputMode="decimal" value={f.dailyMaxLoss} onChange={(e) => setF({ ...f, dailyMaxLoss: num(e.target.value) })} placeholder="mis. 500000" /></label>
        <label className="flex flex-col gap-1.5"><span className={FIELD_LABEL}>Maks. loss per minggu ({currency})</span><input className={cn(FIELD, "font-mono")} inputMode="decimal" value={f.weeklyMaxLoss} onChange={(e) => setF({ ...f, weeklyMaxLoss: num(e.target.value) })} placeholder="mis. 1500000" /></label>
        <label className="flex flex-col gap-1.5"><span className={FIELD_LABEL}>Maks. jumlah trade per hari</span><input className={cn(FIELD, "font-mono")} inputMode="numeric" value={f.dailyMaxTrades} onChange={(e) => setF({ ...f, dailyMaxTrades: num(e.target.value).replace(/\./g, "") })} placeholder="mis. 5" /></label>
        {err && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-700 dark:text-[#fca5a5]">{err}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {initial ? <button type="button" onClick={() => save(true)} disabled={busy} className="h-11 rounded-xl px-3 text-sm font-bold text-red-600 hover:bg-red-400/10 dark:text-[#f87171]">Hapus batas</button> : <span />}
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="h-11 rounded-xl border border-border px-5 text-sm font-bold hover:bg-secondary/60 dark:border-[#7a8cff]/30 dark:bg-white/[0.04]">Batal</button>
            <button type="submit" disabled={busy} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-60", BTN_PRIMARY)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Simpan</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function RiskLimitsCard({ accountId, currency }: { accountId: string; currency?: string }) {
  const { data } = useRiskLimits(accountId);
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const cur = currency ?? data.currency ?? "IDR";
  const L = data.limit;
  const money = (v: number) => formatCurrency(v, cur);
  const todayLoss = Math.max(0, -data.today.pnl), weekLoss = Math.max(0, -data.week.pnl);
  const alerts: { level: "red" | "amber"; text: string }[] = [];
  if (L?.dailyMaxLoss) { const p = (todayLoss / L.dailyMaxLoss) * 100; if (p >= 100) alerts.push({ level: "red", text: "Batas loss harian tercapai. Berhenti trading hari ini." }); else if (p >= 70) alerts.push({ level: "amber", text: `Loss hari ini sudah ${Math.round(p)}% dari batas harian.` }); }
  if (L?.weeklyMaxLoss) { const p = (weekLoss / L.weeklyMaxLoss) * 100; if (p >= 100) alerts.push({ level: "red", text: "Batas loss mingguan tercapai. Pertimbangkan libur sampai minggu depan." }); else if (p >= 70) alerts.push({ level: "amber", text: `Loss minggu ini sudah ${Math.round(p)}% dari batas mingguan.` }); }
  if (L?.dailyMaxTrades) { if (data.today.count > L.dailyMaxTrades) alerts.push({ level: "red", text: `Trade hari ini (${data.today.count}) melewati batas ${L.dailyMaxTrades}. Ini tanda overtrade.` }); else if (data.today.count === L.dailyMaxTrades) alerts.push({ level: "amber", text: "Jumlah trade hari ini sudah mencapai batas." }); }

  return (
    <div className={cn(PANEL, "flex flex-col gap-4 p-5 md:px-6")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4f6bff]/15 text-[#3b57e8] dark:text-[#9db0ff]"><ShieldCheck className="h-5 w-5" /></span>
          <div><h2 className={H2}>Batas risiko</h2><p className={CAP}>{L ? "Pemakaian hari ini dan minggu ini" : "Tetapkan batas loss dan jumlah trade supaya kamu diingatkan sebelum kelewatan"}</p></div>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={cn("inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-bold", L ? "border border-[#7a8cff]/40 text-[#3b57e8] hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]" : BTN_PRIMARY)}><SlidersHorizontal className="h-4 w-4" />{L ? "Atur" : "Atur batas"}</button>
      </div>
      {L && (
        <>
          {alerts.map((a, i) => (
            <div key={i} role="alert" className={cn("flex items-center gap-2.5 rounded-xl border px-4 py-3 text-[13.5px] font-bold", a.level === "red" ? "border-red-400/40 bg-red-400/10 text-red-700 dark:text-[#fca5a5]" : "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-[#fde68a]")}><AlertTriangle className="h-4 w-4 shrink-0" />{a.text}</div>
          ))}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {L.dailyMaxLoss ? <Meter label="Loss hari ini" used={todayLoss} max={L.dailyMaxLoss} fmt={money} tip="Total kerugian trade yang ditutup hari ini (UTC) dibanding batas harian." /> : null}
            {L.weeklyMaxLoss ? <Meter label="Loss minggu ini" used={weekLoss} max={L.weeklyMaxLoss} fmt={money} tip="Total kerugian bersih Senin sampai hari ini dibanding batas mingguan." /> : null}
            {L.dailyMaxTrades ? <Meter label="Trade hari ini" used={data.today.count} max={L.dailyMaxTrades} fmt={(v) => String(v)} tip="Jumlah trade yang ditutup hari ini dibanding batas harian." /> : null}
          </div>
          <p className={CAP}>{data.breachDays.length > 0 ? `${data.breachDays.length} hari melewati batas dalam 60 hari terakhir. Ditandai titik merah di kalender.` : "Tidak ada hari yang melewati batas dalam 60 hari terakhir."}</p>
        </>
      )}
      {open && <LimitsModal accountId={accountId} currency={cur} initial={L} onClose={() => setOpen(false)} />}
    </div>
  );
}
