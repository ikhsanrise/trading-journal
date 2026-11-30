"use client";
import { ReactNode, useEffect, useState } from "react";
import { Loader2, ImagePlus } from "lucide-react";
import { cn, formatR } from "@/lib/utils";
import { Modal, FIELD, FIELD_LABEL } from "@/components/ea/Modal";
import { Select } from "@/components/ui/Select";
import { BTN_PRIMARY } from "@/lib/theme";

const SESSIONS = [
  { label: "London (07:00–16:00)", value: "london" },
  { label: "New York (14:00–23:00)", value: "newyork" },
  { label: "Asia (00:00–09:00)", value: "asia" },
  { label: "Sydney (04:00–13:00)", value: "sydney" },
];
const TIMEFRAMES = ["M1","M5","M15","M30","H1","H4","D1","W1"];
const MOODS = ["😖","😕","😐","🙂","😎"];
const MOOD_LABELS = ["Sangat buruk","Buruk","Netral","Baik","Sangat percaya diri"];
const SETUP_CATS = ["A","A+","A++","B"];

const Sec = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-2xl border border-[#7a8cff]/20 bg-secondary/30 p-4 md:p-5 dark:bg-white/[0.03]">
    <h3 className="text-[15px] font-extrabold tracking-[-0.01em]">{title}</h3>
    {children}
  </section>
);
const F = ({ label, children, className, div }: { label: string; children: ReactNode; className?: string; div?: boolean }) => {
  const Tag = div ? "div" : "label";
  return <Tag className={cn("flex min-w-0 flex-col gap-1.5", className)}><span className={FIELD_LABEL}>{label}</span>{children}</Tag>;
};

interface Props {
  trade?: any;
  onClose: () => void;
  onSaved: () => void;
  onOpenReview?: (trade: any) => void;
}

export default function TradeFormModal({ trade, onClose, onSaved, onOpenReview }: Props) {
  const [setups, setSetups] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toDateStr = (d: any) => d ? new Date(d).toISOString().split("T")[0] : "";
  const toTimeStr = (d: any) => d ? new Date(d).toTimeString().slice(0, 5) : "";

  const [form, setForm] = useState<Record<string, any>>({
    accountId: trade?.accountId ?? "",
    symbol: trade?.symbol ?? "",
    direction: trade?.direction ?? "long",
    entryDate: toDateStr(trade?.entryDate) || new Date().toISOString().split("T")[0],
    entryTime: toTimeStr(trade?.entryDate) || "09:00",
    entryPrice: String(trade?.entryPrice ?? ""),
    stopLoss: String(trade?.stopLoss ?? ""),
    takeProfit: String(trade?.takeProfit ?? ""),
    lotSize: String(trade?.lotSize ?? ""),
    exitDate: toDateStr(trade?.exitDate),
    exitTime: toTimeStr(trade?.exitDate),
    exitPrice: String(trade?.exitPrice ?? ""),
    pnl: String(trade?.pnl ?? ""),
    commission: String(trade?.commission ?? "0"),
    swap: String(trade?.swap ?? "0"),
    setupId: trade?.setupId ?? "",
    setupCategory: trade?.setupCategory ?? "",
    session: trade?.session ?? "",
    timeframe: trade?.timeframe ?? "H4",
    notes: trade?.notes ?? "",
    mood: trade?.mood ?? 3,
    tags: (trade?.tags ?? []).join(", "),
  });

  const [calc, setCalc] = useState({ riskPips: 0, rewardPips: 0, rr: 0, rMultiple: 0 });

  useEffect(() => {
    fetch("/api/setups").then((r) => r.json()).then(setSetups);
    fetch("/api/dashboard").then((r) => r.json()).then((d) => {
      setAccounts(d.accounts ?? []);
      if (!form.accountId && d.account) setForm((f) => ({ ...f, accountId: d.account.id }));
    });
  }, []);

  useEffect(() => {
    const entry = parseFloat(form.entryPrice);
    const sl = parseFloat(form.stopLoss);
    const tp = parseFloat(form.takeProfit);
    const exit = parseFloat(form.exitPrice);
    if (!entry || !sl) return;
    const riskPips = Math.abs(entry - sl);
    const rewardPips = tp ? Math.abs(tp - entry) : 0;
    const rr = rewardPips && riskPips ? rewardPips / riskPips : 0;
    let rMultiple = 0;
    if (exit && riskPips) {
      const diff = form.direction === "long" ? exit - entry : entry - exit;
      rMultiple = Math.round((diff / riskPips) * 10) / 10;
    }
    setCalc({
      riskPips: Math.round(riskPips * 100) / 100,
      rewardPips: Math.round(rewardPips * 100) / 100,
      rr: Math.round(rr * 100) / 100,
      rMultiple,
    });
  }, [form.entryPrice, form.stopLoss, form.takeProfit, form.exitPrice, form.direction]);

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target?.value ?? e }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.accountId) { setError("Pilih akun trading dulu."); return; }
    setSaving(true);
    setError("");
    const payload = { ...form, tags: form.tags.split(",").map((t: string) => t.trim()).filter(Boolean) };
    const isEdit = !!trade;
    const res = await fetch(isEdit ? `/api/trades/${trade.id}` : "/api/trades", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) { onSaved(); } else {
      try {
        const d = await res.json();
        setError(d.error ?? "Gagal menyimpan trade");
      } catch { setError("Gagal menyimpan trade"); }
    }
    setSaving(false);
  }

  const INPUT = cn(FIELD, "h-11");
  const acc = accounts.find((a) => a.id === form.accountId);
  const ccy: string = acc?.currency ?? trade?.account?.currency ?? "";
  const num = (v: string) => v.replace(/[^0-9.\-]/g, "");
  const setNum = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: num(e.target.value) }));

  return (
    <Modal wide title={trade ? "Edit Trade" : "Trade Baru"} subtitle={trade ? `${trade.symbol} · ${trade.direction === "long" ? "Long" : "Short"}` : "Catat trade manual: forex & komoditas"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <F div label="Akun trading">
          <Select ariaLabel="Akun trading" value={form.accountId} onChange={(v) => setForm((f) => ({ ...f, accountId: v }))} placeholder="Pilih akun..." options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }))} buttonClass="h-11" />
        </F>

        <Sec title="Info dasar">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <F label="Simbol"><input className={cn(INPUT, "uppercase")} value={form.symbol} onChange={set("symbol")} placeholder="XAUUSD, EURUSD..." required /></F>
            <div className="flex flex-col gap-1.5">
              <span className={FIELD_LABEL}>Arah</span>
              <div className="grid h-11 grid-cols-2 gap-2" role="group" aria-label="Arah trade">
                {(["long", "short"] as const).map((d) => {
                  const on = form.direction === d;
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, direction: d }))}
                      className={cn("rounded-xl border text-sm font-extrabold transition-colors",
                        on && d === "long" ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-700 dark:text-[#4ade80]"
                        : on ? "border-red-400/60 bg-red-400/15 text-red-700 dark:text-[#f87171]"
                        : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground dark:border-[#7a8cff]/30 dark:bg-white/5 dark:text-[#c3cbf0]")}>
                      {d === "long" ? "Long ↑" : "Short ↓"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <F label="Harga entry"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.entryPrice} onChange={setNum("entryPrice")} placeholder="0.00" required /></F>
            <F label="Stop loss"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.stopLoss} onChange={setNum("stopLoss")} placeholder="0.00" /></F>
            <F label="Take profit"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.takeProfit} onChange={setNum("takeProfit")} placeholder="0.00" /></F>
            <F label="Lot"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.lotSize} onChange={setNum("lotSize")} placeholder="0.01" required /></F>
          </div>

          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <F label="Tanggal entry"><input type="date" className={cn(INPUT, "dark:[color-scheme:dark]")} value={form.entryDate} onChange={set("entryDate")} required /></F>
            <F label="Jam entry"><input type="time" className={cn(INPUT, "dark:[color-scheme:dark]")} value={form.entryTime} onChange={set("entryTime")} /></F>
            <F label={`Komisi${ccy ? ` (${ccy})` : ""}`}><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.commission} onChange={setNum("commission")} placeholder="0" /></F>
            <F label="Swap"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.swap} onChange={setNum("swap")} placeholder="0" /></F>
          </div>

          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <F label="Harga exit"><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.exitPrice} onChange={setNum("exitPrice")} placeholder="0.00" /></F>
            <F label="Tanggal exit"><input type="date" className={cn(INPUT, "dark:[color-scheme:dark]")} value={form.exitDate} onChange={set("exitDate")} /></F>
            <F label="Jam exit"><input type="time" className={cn(INPUT, "dark:[color-scheme:dark]")} value={form.exitTime} onChange={set("exitTime")} /></F>
            <F label={`P&L${ccy ? ` (${ccy})` : ""}`}><input className={cn(INPUT, "font-mono")} inputMode="decimal" value={form.pnl} onChange={setNum("pnl")} placeholder="0.00" /></F>
          </div>

          {form.entryPrice && form.stopLoss && (
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4" aria-live="polite">
              {[
                { k: "Risiko (jarak SL)", v: `${calc.riskPips} poin` },
                { k: "Reward (jarak TP)", v: `${calc.rewardPips} poin` },
                { k: "R:R rencana", v: `1 : ${calc.rr}` },
                { k: "R aktual", v: formatR(calc.rMultiple), c: calc.rMultiple > 0 ? "text-emerald-600 dark:text-[#4ade80]" : calc.rMultiple < 0 ? "text-red-600 dark:text-[#f87171]" : "" },
              ].map((x) => (
                <div key={x.k} className="rounded-xl bg-secondary/50 p-3 dark:bg-white/[0.04]"><span className={FIELD_LABEL}>{x.k}</span><div className={cn("mt-1 font-mono text-[14px] font-bold tabular-nums", x.c)}>{x.v}</div></div>
              ))}
            </div>
          )}
        </Sec>

        <Sec title="Konteks & analisis">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            <F div label="Setup / strategi"><Select ariaLabel="Setup" value={form.setupId} onChange={(v) => setForm((f) => ({ ...f, setupId: v }))} placeholder="Tanpa setup" options={[{ value: "", label: "Tanpa setup" }, ...setups.map((s) => ({ value: s.id, label: s.name }))]} buttonClass="h-11" /></F>
            <F div label="Sesi trading"><Select ariaLabel="Sesi" value={form.session} onChange={(v) => setForm((f) => ({ ...f, session: v }))} placeholder="Pilih sesi" options={[{ value: "", label: "Tidak diisi" }, ...SESSIONS.map((s) => ({ value: s.value, label: s.label }))]} buttonClass="h-11" /></F>
            <F div label="Timeframe"><Select ariaLabel="Timeframe" value={form.timeframe} onChange={(v) => setForm((f) => ({ ...f, timeframe: v }))} options={TIMEFRAMES.map((tf) => ({ value: tf, label: tf }))} buttonClass="h-11" /></F>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Kategori setup</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Kategori setup">
              {SETUP_CATS.map((cat) => {
                const on = form.setupCategory === cat;
                return (
                  <button key={cat} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, setupCategory: f.setupCategory === cat ? "" : cat }))}
                    className={cn("h-10 min-w-[56px] rounded-full border px-4 text-[13px] font-extrabold transition-colors", on ? "border-[#4f6bff] bg-[#4f6bff]/25 text-[#3b57e8] dark:text-[#d6dcff]" : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground dark:border-[#7a8cff]/30 dark:bg-white/5 dark:text-[#c3cbf0]")}>
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Mood saat entry</span>
            <div className="grid grid-cols-5 gap-2.5" role="group" aria-label="Mood saat entry">
              {MOODS.map((emoji, i) => {
                const on = form.mood === i + 1;
                return (
                  <button key={i} type="button" aria-pressed={on} aria-label={MOOD_LABELS[i]} title={MOOD_LABELS[i]} onClick={() => setForm((f) => ({ ...f, mood: i + 1 }))}
                    className={cn("flex h-12 items-center justify-center rounded-xl border text-xl transition-colors", on ? "border-[#4f6bff] bg-[#4f6bff]/25 ring-2 ring-[#4f6bff]/30" : "border-border bg-secondary/40 hover:bg-secondary dark:border-[#7a8cff]/30 dark:bg-white/5 dark:hover:bg-white/10")}>
                    {emoji}
                  </button>
                );
              })}
            </div>
          </div>

          <F label="Tag (pisahkan dengan koma)"><input className={INPUT} value={form.tags} onChange={set("tags")} placeholder="snr, confluence, breakout..." /></F>
          <F label="Catatan & analisis"><textarea className={cn(FIELD, "h-auto min-h-[96px] resize-y py-3 font-medium leading-relaxed")} value={form.notes} onChange={set("notes")} placeholder="Setup, alasan entry, apa yang terjadi..." /></F>
        </Sec>

        <div className="flex items-center gap-3.5 rounded-2xl border border-dashed border-[#7a8cff]/40 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#4f6bff]/15 text-[#3b57e8] dark:text-[#9db0ff]"><ImagePlus className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <b className="text-sm">Screenshot chart, checklist, dan kesalahan</b>
            <p className="mt-0.5 text-xs text-muted-foreground dark:text-[#8a94c4]">{trade ? "Diatur di jendela Review trade supaya bisa lebih dari dua gambar." : "Tersedia setelah trade disimpan: klik barisnya di Trade Log."}</p>
          </div>
          {trade && onOpenReview && <button type="button" onClick={() => onOpenReview(trade)} className="h-10 shrink-0 rounded-xl border border-[#7a8cff]/40 px-4 text-[13px] font-bold text-[#3b57e8] transition-colors hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]">Buka review</button>}
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-700 dark:text-[#fca5a5]">{error}</p>}

        <div className="flex items-center justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-border px-5 text-sm font-bold transition-colors hover:bg-secondary/60 dark:border-[#7a8cff]/30 dark:bg-white/[0.04]">Batal</button>
          <button type="submit" disabled={saving} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-bold disabled:opacity-60", BTN_PRIMARY)}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}{saving ? "Menyimpan..." : trade ? "Simpan perubahan" : "Simpan trade"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
