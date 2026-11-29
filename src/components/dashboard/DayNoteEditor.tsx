"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, NotebookPen } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY } from "@/lib/theme";

/** Editor catatan harian untuk satu tanggal. Tersimpan otomatis saat fokus pindah atau tanggal diganti. */
export default function DayNoteEditor({ date, onSaved }: { date: string; onSaved?: () => void }) {
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [just, setJust] = useState(false);
  const noteRef = useRef(""), savedRef = useRef(""), dateRef = useRef(date);
  noteRef.current = note;

  async function persist(d: string, text: string) {
    if (text.trim() === savedRef.current.trim()) return;
    setSaving(true);
    try {
      const r = await fetch("/api/day-notes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: d, note: text }) });
      if (r.ok) {
        if (d === dateRef.current) { setSaved(text.trim()); savedRef.current = text.trim(); setJust(true); setTimeout(() => setJust(false), 1800); }
        onSaved?.();
      }
    } finally { setSaving(false); }
  }

  useEffect(() => {
    let live = true;
    setLoaded(false); setNote(""); setSaved(""); savedRef.current = ""; dateRef.current = date;
    fetch(`/api/day-notes?date=${date}`)
      .then((r) => r.json())
      .then((d) => { if (!live) return; setNote(d.note ?? ""); setSaved(d.note ?? ""); savedRef.current = d.note ?? ""; setLoaded(true); })
      .catch(() => live && setLoaded(true));
    // simpan catatan tanggal sebelumnya bila belum tersimpan
    return () => { live = false; if (noteRef.current.trim() !== savedRef.current.trim()) persist(date, noteRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const dirty = loaded && note.trim() !== saved.trim();
  return (
    <div className="mt-4 flex flex-col gap-2">
      <label htmlFor="cal-note" className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground dark:text-[#8a94c4]"><NotebookPen className="h-3.5 w-3.5" />Notes</label>
      <textarea id="cal-note" rows={3} maxLength={4000} value={note} disabled={!loaded}
        onChange={(e) => setNote(e.target.value)} onBlur={() => persist(date, noteRef.current)}
        placeholder="Catatan hari ini: kondisi market, emosi, evaluasi..."
        className="w-full resize-y rounded-xl border border-border bg-secondary/40 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-[#4f6bff] focus:ring-2 focus:ring-[#4f6bff]/30 dark:border-[#7a8cff]/30 dark:bg-white/5" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{just ? "Tersimpan" : dirty ? "Belum disimpan" : saved ? "Tersimpan" : "Otomatis tersimpan"}</span>
        <button type="button" onClick={() => persist(date, note)} disabled={!dirty || saving} className={cn("inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-40", BTN_PRIMARY)}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : just ? <Check className="h-3.5 w-3.5" /> : null}{saving ? "Saving..." : "Save note"}
        </button>
      </div>
    </div>
  );
}
