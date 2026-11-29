"use client";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ea/Modal";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY } from "@/lib/theme";
import { WEIGHT_LABEL } from "@/lib/review-shared";

type Row = { id: string; title: string; weight: number; stat?: { checked: number; total: number } };
let seq = 0;
const nid = () => `new-${Date.now()}-${seq++}`;
const FIELD = "h-11 rounded-xl border border-border dark:border-[#7a8cff]/30 bg-secondary/40 dark:bg-white/5 px-3 text-sm font-semibold outline-none focus:border-[#4f6bff] focus:ring-2 focus:ring-[#4f6bff]/30";

/** Editor checklist aturan berbobot. setupId "*" = aturan umum yang berlaku di semua setup. */
export default function SetupRulesModal({ setupId, name, onClose, onSaved }: { setupId: string; name: string; onClose: () => void; onSaved?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/setup-rules?setupId=${encodeURIComponent(setupId)}`)
      .then((r) => r.json())
      .then((d) => { if (live) { setRows(d.rules ?? []); setLoading(false); } })
      .catch(() => { if (live) { setErr("Gagal memuat aturan"); setLoading(false); } });
    return () => { live = false; };
  }, [setupId]);

  const move = (i: number, d: number) => setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const add = () => { const t = draft.trim(); if (!t) return; setRows((r) => [...r, { id: nid(), title: t, weight: 3 }]); setDraft(""); };

  async function save() {
    setSaving(true); setErr("");
    try {
      const body = { setupId, rules: rows.map((r) => ({ id: r.id, title: r.title, weight: r.weight })) };
      const res = await fetch("/api/setup-rules", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Gagal menyimpan");
      onSaved?.(); onClose();
    } catch (e: any) { setErr(e.message ?? "Gagal menyimpan"); setSaving(false); }
  }

  return (
    <Modal title="Checklist aturan" subtitle={setupId === "*" ? "Aturan umum: berlaku di semua setup saat mereview trade." : `Setup ${name}. Dipakai sebagai checklist saat mereview trade.`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="rounded-xl border border-[#7a8cff]/20 bg-[#4f6bff]/[0.08] px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground dark:text-[#c3cbf0]">
          <b className="text-foreground">Wajib</b> (bobot 3) yang dilanggar menandai trade tidak disiplin. <b className="text-foreground">Penting</b> (bobot 2) dan <b className="text-foreground">Opsional</b> (bobot 1) hanya menurunkan skor.
        </p>
        {loading ? <div className="h-32 animate-pulse rounded-xl bg-secondary/50" /> : (
          <div className="flex flex-col gap-2">
            {rows.length === 0 && <p className="py-2 text-sm text-muted-foreground dark:text-[#8a94c4]">Belum ada aturan. Tambahkan di bawah.</p>}
            {rows.map((r, i) => {
              const pct = r.stat && r.stat.total > 0 ? Math.round((r.stat.checked / r.stat.total) * 100) : null;
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#7a8cff]/18 bg-secondary/30 p-2 dark:bg-white/[0.04]">
                  <div className="flex flex-col">
                    <button type="button" aria-label="Naikkan" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-5 w-7 items-center justify-center text-muted-foreground enabled:hover:text-foreground disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Turunkan" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="flex h-5 w-7 items-center justify-center text-muted-foreground enabled:hover:text-foreground disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                  </div>
                  <input aria-label="Aturan" value={r.title} maxLength={160} onChange={(e) => setRows((a) => a.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x)))} className={cn(FIELD, "min-w-[160px] flex-1")} />
                  <select aria-label="Bobot" value={r.weight} onChange={(e) => setRows((a) => a.map((x) => (x.id === r.id ? { ...x, weight: +e.target.value } : x)))} className={cn(FIELD, "w-[108px]")}>
                    {[3, 2, 1].map((w) => <option key={w} value={w}>{WEIGHT_LABEL[w]}</option>)}
                  </select>
                  <span className={cn("w-[84px] text-right font-mono text-xs", pct !== null && pct < 70 ? "text-red-600 dark:text-[#f87171]" : "text-muted-foreground dark:text-[#8a94c4]")}>{pct === null ? "belum ada data" : `dipatuhi ${pct}%`}</span>
                  <button type="button" aria-label="Hapus aturan" onClick={() => setRows((a) => a.filter((x) => x.id !== r.id))} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-400/10 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={160} placeholder="Tambah aturan, mis. Stop loss dipasang sebelum entry" className={cn(FIELD, "flex-1")} />
          <button type="submit" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#7a8cff]/40 px-4 text-sm font-bold text-[#3b57e8] transition-colors hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]"><Plus className="h-4 w-4" />Tambah</button>
        </form>
        {err && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-700 dark:text-[#fca5a5]">{err}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-border px-5 text-sm font-bold transition-colors hover:bg-secondary/60 dark:border-[#7a8cff]/30 dark:bg-white/[0.04]">Batal</button>
          <button type="button" onClick={save} disabled={saving || loading} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-50", BTN_PRIMARY)}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Simpan aturan</button>
        </div>
      </div>
    </Modal>
  );
}
