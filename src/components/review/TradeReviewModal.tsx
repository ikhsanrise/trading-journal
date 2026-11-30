"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, Plus, X } from "lucide-react";
import { Modal } from "@/components/ea/Modal";
import { Select } from "@/components/ui/Select";
import { cn, formatCurrency } from "@/lib/utils";
import { BTN_PRIMARY } from "@/lib/theme";
import { compressImage } from "@/lib/image-compress";
import { scoreChecks, WEIGHT_LABEL, type RuleLite } from "@/lib/review-shared";

type Shot = { id: string; kind: string; url: string };
const LB = "text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]";
const px = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 5 }));
const WCLS: Record<number, string> = {
  3: "bg-amber-400/15 text-amber-700 dark:text-[#facc15]",
  2: "bg-sky-400/15 text-sky-700 dark:text-[#7dd3fc]",
  1: "bg-[#7a8cff]/15 text-[#3b57e8] dark:text-[#9db0ff]",
};

export default function TradeReviewModal({ trade, onClose, onSaved }: { trade: any; onClose: () => void; onSaved?: () => void }) {
  const cur: string = trade.account?.currency ?? "USD";
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState<RuleLite[]>([]);
  const [hasSetup, setHasSetup] = useState(true);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const [clean, setClean] = useState(false);
  const [note, setNote] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [newTag, setNewTag] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [setups, setSetups] = useState<{ id: string; name: string }[]>([]);
  const [setupId, setSetupId] = useState<string>(trade.setupId ?? "");
  const [setupBusy, setSetupBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickKind = useRef<string>("other");

  useEffect(() => {
    let live = true;
    fetch(`/api/trade-reviews?tradeId=${trade.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (!live) return;
        setRules(d.rules ?? []); setHasSetup(!!d.hasSetup); setShots(d.shots ?? []); setOptions(d.mistakeOptions ?? []);
        if (d.review) { setChecks(d.review.ruleChecks ?? {}); setMistakes(d.review.mistakes ?? []); setClean(!!d.review.clean); setNote(d.review.note ?? ""); }
        setLoading(false);
      })
      .catch(() => { if (live) { setErr("Gagal memuat review"); setLoading(false); } });
    return () => { live = false; };
  }, [trade.id]);

  useEffect(() => {
    fetch("/api/setups").then((r) => r.json()).then((d) => { if (Array.isArray(d)) setSetups(d.map((x: any) => ({ id: x.id, name: x.name }))); }).catch(() => {});
  }, []);

  async function changeSetup(v: string) {
    const prev = setupId;
    setSetupId(v); setSetupBusy(true); setErr("");
    try {
      const r = await fetch(`/api/trades/${trade.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ setupId: v }) });
      if (!r.ok) throw new Error("Gagal mengganti setup");
      const d = await fetch(`/api/trade-reviews?tradeId=${trade.id}`).then((x) => x.json());
      setRules(d.rules ?? []); setHasSetup(!!d.hasSetup);
      onSaved?.();
    } catch (e: any) { setSetupId(prev); setErr(e.message ?? "Gagal mengganti setup"); }
    setSetupBusy(false);
  }

  const { score, violated } = scoreChecks(rules, checks);
  const touch = () => { setDirty(true); setSaved(false); };

  async function save(): Promise<boolean> {
    setSaving(true); setErr("");
    let ok = false;
    try {
      const r = await fetch("/api/trade-reviews", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tradeId: trade.id, ruleChecks: checks, mistakes, clean, note }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Gagal menyimpan");
      setDirty(false); setSaved(true); onSaved?.(); ok = true;
    } catch (e: any) { setErr(e.message ?? "Gagal menyimpan"); }
    setSaving(false);
    return ok;
  }
  const saveAndClose = async () => { if (await save()) onClose(); };
  const close = () => { if (dirty) save().finally(onClose); else onClose(); };

  const upload = useCallback(async (file: File, kind: string) => {
    setErr(""); setBusy(kind);
    try {
      const small = await compressImage(file);
      const fd = new FormData();
      fd.append("file", small); fd.append("tradeId", trade.id); fd.append("kind", kind);
      const r = await fetch("/api/shots", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "Upload gagal");
      setShots((s) => [...s, d]);
    } catch (e: any) { setErr(e.message ?? "Upload gagal"); }
    setBusy(null);
  }, [trade.id]);

  // tempel gambar dari clipboard: masuk ke slot kosong (sebelum, sesudah, lalu lainnya)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("image/"));
      if (!f) return;
      e.preventDefault();
      const has = (k: string) => shots.some((s) => s.kind === k);
      upload(f, !has("before") ? "before" : !has("after") ? "after" : "other");
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [shots, upload]);

  // cegah browser membuka gambar yang dilepas di luar kotak unggah
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); setDrag(null);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("drop", drop); };
  }, []);

  const dropProps = (kind: string) => ({
    onDragEnter: (e: React.DragEvent) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDrag(kind); } },
    onDragOver: (e: React.DragEvent) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag((d) => (d === kind ? null : d)); },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation(); setDrag(null);
      const files: File[] = Array.from(e.dataTransfer.files as FileList).filter((f: File) => f.type.startsWith("image/"));
      if (!files.length) { setErr("File yang dilepas bukan gambar"); return; }
      (async () => { for (let i = 0; i < Math.min(files.length, 4); i++) await upload(files[i], i === 0 ? kind : "other"); })();
    },
  });

  async function removeShot(id: string) {
    setShots((s) => s.filter((x) => x.id !== id));
    await fetch(`/api/shots?id=${id}`, { method: "DELETE" });
  }
  const choose = (kind: string) => { pickKind.current = kind; fileRef.current?.click(); };
  const toggleMistake = (m: string) => { setClean(false); setMistakes((a) => (a.includes(m) ? a.filter((x) => x !== m) : [...a, m])); touch(); };
  async function addTag() {
    const name = (newTag ?? "").trim();
    setNewTag(null);
    if (!name) return;
    await fetch("/api/mistake-tags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    setOptions((o) => (o.includes(name) ? o : [...o, name]));
    setClean(false); setMistakes((a) => (a.includes(name) ? a : [...a, name])); touch();
  }

  const pnl = trade.pnl ?? 0;
  const long = trade.direction === "long";
  const fmtT = (d: string | null) => (d ? new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

  const slot = (kind: "before" | "after", label: string) => {
    const s = shots.find((x) => x.kind === kind);
    return (
      <div className="flex flex-col gap-2" {...dropProps(s ? "other" : kind)}>
        <span className={LB}>{label}</span>
        {s ? (
          <div className={cn("group relative h-[190px] overflow-hidden rounded-2xl border bg-black/20 transition-colors", drag === "other" ? "border-[#9db0ff] ring-2 ring-[#4f6bff]/40" : "border-[#7a8cff]/30")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.url} alt={label} className="h-full w-full cursor-zoom-in object-cover" onClick={() => setZoom(s.url)} />
            <button type="button" aria-label="Hapus gambar" onClick={() => removeShot(s.id)} className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/20 bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"><X className="h-4 w-4" /></button>
          </div>
        ) : (
          <button type="button" onClick={() => choose(kind)} disabled={busy !== null} className={cn("flex h-[190px] flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed bg-secondary/30 text-muted-foreground transition-colors hover:border-[#9db0ff] hover:bg-[#4f6bff]/10 dark:bg-white/[0.03] dark:text-[#c3cbf0]", drag === kind ? "border-[#9db0ff] bg-[#4f6bff]/15" : "border-[#7a8cff]/45")}>
            {busy === kind ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#4f6bff]/15 text-[#3b57e8] dark:text-[#9db0ff]"><ImagePlus className="h-5 w-5" /></span>}
            <b className="text-sm text-foreground">Tambah screenshot</b>
            <span className="text-xs">{drag === kind ? "Lepas gambar di sini" : "klik, seret, atau tempel (Ctrl/⌘ + V)"}</span>
          </button>
        )}
      </div>
    );
  };
  const extras = shots.filter((s) => s.kind === "other");

  return (
    <Modal wide title={`${trade.symbol} · ${long ? "Long" : "Short"}`} subtitle={`${fmtT(trade.entryDate)}${trade.exitDate ? ` → ${fmtT(trade.exitDate)}` : ""}${setups.find((x) => x.id === setupId)?.name ? ` · ${setups.find((x) => x.id === setupId)?.name}` : trade.setup?.name && !setups.length ? ` · ${trade.setup.name}` : ""}`} onClose={close}>
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6">
          {[
            { k: "Entry", v: px(trade.entryPrice) }, { k: "SL", v: px(trade.stopLoss), c: "text-red-600 dark:text-[#f87171]" }, { k: "TP", v: px(trade.takeProfit), c: "text-emerald-600 dark:text-[#4ade80]" },
            { k: "Exit", v: px(trade.exitPrice) }, { k: "Lot", v: String(trade.lotSize ?? "—") },
            { k: "P&L", v: formatCurrency(pnl, cur), c: pnl > 0 ? "text-emerald-600 dark:text-[#4ade80]" : pnl < 0 ? "text-red-600 dark:text-[#f87171]" : "" },
          ].map((x) => (
            <div key={x.k} className="rounded-xl bg-secondary/50 p-3 dark:bg-white/[0.04]"><span className={LB}>{x.k}</span><div className={cn("mt-1 truncate font-mono text-[14px] font-bold tabular-nums", x.c)}>{x.v}</div></div>
          ))}
        </div>

        {/* Screenshot */}
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3"><h3 className="text-[17px] font-extrabold">Screenshot chart</h3><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">Dikompres otomatis ke WebP</span></div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">{slot("before", "Sebelum entry")}{slot("after", "Setelah exit")}</div>
          {shots.length > 0 && (
            <div className="flex flex-wrap gap-3" {...dropProps("other")}>
              {extras.map((s) => (
                <div key={s.id} className="group relative h-24 w-36 overflow-hidden rounded-xl border border-[#7a8cff]/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt="Gambar tambahan" className="h-full w-full cursor-zoom-in object-cover" onClick={() => setZoom(s.url)} />
                  <button type="button" aria-label="Hapus gambar" onClick={() => removeShot(s.id)} className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"><X className="h-3.5 w-3.5" /></button>
                </div>
              ))}
              <button type="button" onClick={() => choose("other")} disabled={busy !== null} className="flex h-24 w-36 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#7a8cff]/45 text-xs font-semibold text-[#3b57e8] transition-colors hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]">{busy === "other" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Gambar lain</button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f, pickKind.current); e.target.value = ""; }} />
        </section>

        {/* Checklist */}
        <section className="flex flex-col gap-1.5 rounded-2xl border border-[#7a8cff]/20 bg-secondary/30 p-5 dark:bg-white/[0.04]">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-[17px] font-extrabold">Checklist aturan</h3><p className="mt-0.5 text-xs text-muted-foreground dark:text-[#8a94c4]">Aturan setup + aturan umum. Centang yang kamu patuhi.</p></div>
            {score !== null && <span className={cn("rounded-full border px-3 py-1.5 text-[13px] font-extrabold", violated ? "border-red-400/40 bg-red-400/10 text-red-700 dark:text-[#f87171]" : score >= 80 ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-700 dark:text-[#4ade80]" : "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-[#facc15]")}>Skor {score}%{violated ? " · ada Wajib dilanggar" : ""}</span>}
          </div>
          <div className="mb-2 flex flex-col gap-1.5">
            <span className={LB}>Setup trade</span>
            <div className="flex items-center gap-2.5">
              <Select ariaLabel="Setup trade" value={setupId} onChange={changeSetup} placeholder="Pilih setup" options={[{ value: "", label: "Tanpa setup" }, ...setups.map((x) => ({ value: x.id, label: x.name }))]} className="w-full max-w-[320px]" />
              {setupBusy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>
          </div>
          {loading ? <div className="h-24 animate-pulse rounded-xl bg-secondary/50" /> : rules.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground dark:text-[#8a94c4]">{hasSetup ? "Setup ini belum punya checklist. Tambahkan aturannya di halaman Playbook." : "Pilih setup di atas supaya checklist-nya muncul, atau buat aturan umum di Playbook."}</p>
          ) : rules.map((r) => {
            const on = !!checks[r.id];
            const miss = !on && r.weight === 3;
            return (
              <label key={r.id} className="flex cursor-pointer items-center gap-3 border-t border-border/60 py-3 text-sm font-semibold dark:border-[#7a8cff]/12">
                <input type="checkbox" className="sr-only" checked={on} onChange={() => { setChecks((c) => ({ ...c, [r.id]: !c[r.id] })); touch(); }} />
                <span aria-hidden className={cn("flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border-[1.5px]", on ? "border-[#4f6bff] bg-[#4f6bff]" : miss && dirty ? "border-red-400 bg-red-400/20" : "border-[#7a8cff]/50")}>{on && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.2} />}</span>
                <span className="flex-1">{r.title}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide", WCLS[r.weight] ?? WCLS[3])}>{WEIGHT_LABEL[r.weight] ?? "Wajib"}</span>
              </label>
            );
          })}
        </section>

        {/* Kesalahan */}
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3"><h3 className="text-[17px] font-extrabold">Tag kesalahan</h3><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">Pilih satu atau lebih, atau tandai trade bersih</span></div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" aria-pressed={clean} onClick={() => { setClean((c) => !c); setMistakes([]); touch(); }} className={cn("inline-flex h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold transition-colors", clean ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-700 dark:text-[#4ade80]" : "border-[#7a8cff]/30 bg-secondary/40 text-muted-foreground hover:text-foreground dark:bg-white/[0.04] dark:text-[#c3cbf0]")}>{clean && <Check className="h-3.5 w-3.5" strokeWidth={3} />}Trade bersih</button>
            {options.map((m) => {
              const on = mistakes.includes(m);
              return <button key={m} type="button" aria-pressed={on} onClick={() => toggleMistake(m)} className={cn("inline-flex h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold transition-colors", on ? "border-red-400/50 bg-red-400/15 text-red-700 dark:text-[#fecaca]" : "border-[#7a8cff]/30 bg-secondary/40 text-muted-foreground hover:text-foreground dark:bg-white/[0.04] dark:text-[#c3cbf0]")}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{m}</button>;
            })}
            {newTag === null ? (
              <button type="button" onClick={() => setNewTag("")} className="inline-flex h-[34px] items-center rounded-full border border-dashed border-[#7a8cff]/45 px-3.5 text-[13px] font-bold text-[#3b57e8] dark:text-[#9db0ff]">+ Tag baru</button>
            ) : (
              <input autoFocus value={newTag} maxLength={40} onChange={(e) => setNewTag(e.target.value)} onBlur={addTag} onKeyDown={(e) => { if (e.key === "Enter") addTag(); if (e.key === "Escape") setNewTag(null); }} placeholder="Nama tag" className="h-[34px] w-40 rounded-full border border-[#7a8cff]/50 bg-secondary/40 px-3.5 text-[13px] font-semibold outline-none focus:border-[#4f6bff] dark:bg-white/5" />
            )}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <label htmlFor="rv-note" className={LB}>Catatan trade</label>
          <textarea id="rv-note" rows={3} value={note} maxLength={4000} onChange={(e) => { setNote(e.target.value); touch(); }} placeholder="Apa yang berjalan baik, apa yang bisa diperbaiki?" className="w-full resize-y rounded-xl border border-border bg-secondary/40 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-[#4f6bff] focus:ring-2 focus:ring-[#4f6bff]/30 dark:border-[#7a8cff]/30 dark:bg-white/5" />
        </section>

        {err && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-700 dark:text-[#fca5a5]">{err}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{saved ? "Review tersimpan" : dirty ? "Ada perubahan, tersimpan otomatis saat ditutup" : ""}</span>
          <div className="flex gap-3">
            <button type="button" onClick={close} className="h-11 rounded-xl border border-border px-5 text-sm font-bold transition-colors hover:bg-secondary/60 dark:border-[#7a8cff]/30 dark:bg-white/[0.04]">Tutup</button>
            <button type="button" onClick={saveAndClose} disabled={saving} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50", BTN_PRIMARY)}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Simpan & tutup</button>
          </div>
        </div>
      </div>

      {zoom && (
        <div className="fixed inset-0 z-[200] flex cursor-zoom-out items-center justify-center bg-black/85 p-4" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Screenshot" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}
    </Modal>
  );
}
