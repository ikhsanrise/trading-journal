"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { PANEL, PAGE, H1, SUB, H2, CAP, LABEL, WIN, LOSS, TABS, TAB, TAB_ON } from "@/lib/theme";
import { HoverTip } from "@/components/ui/HoverTip";
import AccountSwitcher from "@/components/layout/AccountSwitcher";
import TradeReviewModal from "@/components/review/TradeReviewModal";
import LessonHistory from "@/components/review/LessonHistory";
import { addDaysStr, addMonthsStr, mondayOf, monthOf } from "@/lib/review-shared";

type Goal = { text: string; done: boolean };
const DAY = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const SESSION: Record<string, string> = { london: "London", newyork: "New York", "new-york": "New York", ny: "New York", asia: "Asia", tokyo: "Asia", sydney: "Sydney", lainnya: "Lainnya" };
const fmtD = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { timeZone: "UTC", ...o });
const todayStr = () => new Date().toISOString().slice(0, 10);
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const fmtMonth = (m: string, o: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) => new Date(m + "-01T00:00:00Z").toLocaleDateString("id-ID", { timeZone: "UTC", ...o });

export default function ReviewPage() {
  const [accountId, setAccountId] = useState("");
  const [mode, setMode] = useState<"week" | "month">("week");
  const [week, setWeek] = useState(() => mondayOf(todayStr()));
  const [month, setMonth] = useState(() => monthOf(todayStr()));
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState("");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [prevGoals, setPrevGoals] = useState<Goal[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);
  const [hv, setHv] = useState(0);
  const [reviewTrade, setReviewTrade] = useState<any>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cur = mondayOf(todayStr());
  const curMonth = monthOf(todayStr());
  const isM = mode === "month";
  const key = isM ? month : week;
  const atCurrent = isM ? month >= curMonth : week >= cur;
  const W = isM ? "bulan" : "minggu";

  const load = useCallback((silent = false) => {
    if (!accountId) return () => {};
    let live = true;
    if (silent !== true) setLoading(true);
    fetch(`/api/weekly-reviews?${isM ? `month=${month}` : `week=${week}`}&accountId=${accountId}`)
      .then((r) => r.json())
      .then((j) => { if (!live) return; setD(j); setLesson(j.review?.lesson ?? ""); setGoals(j.review?.goals ?? []); setPrevGoals(j.prevGoals ?? []); setStatus(""); setLoading(false); })
      .catch(() => live && setLoading(false));
    return () => { live = false; };
  }, [isM, month, week, accountId]);
  useEffect(() => load(false), [load]);

  async function persist(next: { lesson?: string; goals?: Goal[] }, forWeek = key) {
    setStatus("Menyimpan...");
    try {
      const r = await fetch("/api/weekly-reviews", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ week: forWeek, ...next }) });
      setStatus(r.ok ? "Tersimpan" : "Gagal menyimpan");
      if (r.ok && forWeek !== key) setHv((n) => n + 1);
    } catch { setStatus("Gagal menyimpan"); }
  }
  const onLesson = (v: string) => { setLesson(v); setStatus("Belum disimpan"); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => persist({ lesson: v, goals }), 900); };
  const saveGoals = (g: Goal[]) => { setGoals(g); persist({ goals: g }); };
  const addGoal = () => { const t = draft.trim(); if (!t || goals.length >= 3) return; saveGoals([...goals, { text: t, done: false }]); setDraft(""); };
  const togglePrev = (i: number) => { const g = prevGoals.map((x, j) => (j === i ? { ...x, done: !x.done } : x)); setPrevGoals(g); persist({ goals: g }, isM ? addMonthsStr(month, -1) : addDaysStr(week, -7)); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const money = (v: number) => formatCurrency(v, d?.currency ?? "USD");
  const k = d?.kpi;
  const delta = k && k.prevNet !== 0 ? Math.round(((k.net - k.prevNet) / Math.abs(k.prevNet)) * 100) : null;
  const maxSess = d ? Math.max(1, ...d.sessions.map((s: any) => Math.abs(s.pnl))) : 1;
  const empty = d && k.trades === 0;

  const shotCard = (t: any, tone: "win" | "loss") => (
    <div className={cn(PANEL, "min-w-0 p-[22px] flex flex-col gap-3.5")}>
      <div className="flex items-center justify-between"><span className={cn(LABEL, tone === "win" ? "!text-emerald-600 dark:!text-[#4ade80]" : "!text-red-600 dark:!text-[#f87171]")}>{tone === "win" ? "Trade terbaik" : "Trade terburuk"}</span>{t && <b className={cn("font-mono text-base", tone === "win" ? WIN : LOSS)}>{money(t.pnl)}</b>}</div>
      {!t ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">{tone === "win" ? `Belum ada trade profit ${W} ini.` : `Tidak ada trade rugi ${W} ini.`}</p> : (
        <div className="flex items-center gap-4">
          {t.shot ? (
            <button type="button" onClick={() => setZoom(t.shot)} aria-label={`Perbesar screenshot ${t.symbol}`} className="h-[100px] w-[170px] shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-[#7a8cff]/30 bg-secondary/40 transition-colors hover:border-[#9db0ff] dark:bg-white/[0.03]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.shot} alt={`Screenshot ${t.symbol}`} className="h-full w-full object-cover" />
            </button>
          ) : (
            <button type="button" onClick={() => setReviewTrade(t.trade)} className="flex h-[100px] w-[170px] shrink-0 items-center justify-center rounded-xl border border-dashed border-[#7a8cff]/40 px-3 text-center text-xs text-muted-foreground transition-colors hover:border-[#9db0ff] hover:bg-[#4f6bff]/10 dark:text-[#8a94c4]">Belum ada screenshot. Klik untuk menambah</button>
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <b className="text-[15px]">{t.symbol} · {t.direction === "long" ? "Long" : "Short"}</b>
            <span className="text-[12.5px] text-muted-foreground dark:text-[#8a94c4]">{fmtD(t.date, { weekday: "short", day: "numeric", month: "short" })}{t.setup ? ` · ${t.setup}` : ""}</span>
            <span className="text-[12.5px] text-foreground/80 dark:text-[#c3cbf0]">{t.score !== null ? `Skor checklist ${t.score}%` : "Belum direview"}{t.mistakes.length ? ` · tag: ${t.mistakes.join(", ")}` : ""}</span>
            <button type="button" onClick={() => setReviewTrade(t.trade)} className="mt-0.5 w-fit text-[12.5px] font-bold text-[#3b57e8] hover:underline dark:text-[#9db0ff]">{t.score !== null ? "Buka review" : "Review sekarang"}</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={PAGE}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={H1}>{isM ? "Review Bulanan" : "Review Mingguan"}</h1>
          <p className={SUB}>Rangkuman otomatis dari trade, kalender, dan catatan harianmu</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className={TABS} role="tablist" aria-label="Periode review">
            {(["week", "month"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setStatus(""); }} className={cn(TAB, "h-9 px-4 text-[13px]", mode === m && TAB_ON)}>{m === "week" ? "Mingguan" : "Bulanan"}</button>
            ))}
          </div>
          <AccountSwitcher value={accountId} onChange={setAccountId} />
          <button type="button" aria-label={`${isM ? "Bulan" : "Minggu"} sebelumnya`} onClick={() => (isM ? setMonth(addMonthsStr(month, -1)) : setWeek(addDaysStr(week, -7)))} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary/50 transition-colors hover:bg-secondary dark:border-[#7a8cff]/25 dark:bg-white/[0.04]"><ChevronLeft className="h-4 w-4" /></button>
          <div className="flex min-w-[150px] flex-col items-center">
            {isM ? (
              <><b className="text-[15px]">{month === curMonth ? "Bulan ini" : fmtMonth(month)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{fmtMonth(month)}</span></>
            ) : (
              <><b className="text-[15px]">{week === cur ? "Minggu ini" : `${fmtD(week, { day: "numeric", month: "short" })}`}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{fmtD(week, { day: "numeric", month: "short" })} – {fmtD(addDaysStr(week, 6), { day: "numeric", month: "short", year: "numeric" })}</span></>
            )}
          </div>
          <button type="button" aria-label={`${isM ? "Bulan" : "Minggu"} berikutnya`} disabled={atCurrent} onClick={() => (isM ? setMonth(addMonthsStr(month, 1)) : setWeek(addDaysStr(week, 7)))} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary/50 transition-colors enabled:hover:bg-secondary disabled:opacity-40 dark:border-[#7a8cff]/25 dark:bg-white/[0.04]"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      {(loading || !accountId) && <div className="h-64 animate-pulse rounded-2xl bg-secondary/40" />}

      {d && !loading && d.kind === mode && (
        <>
          {prevGoals.length > 0 && (
            <div className="rounded-2xl border border-[#7a8cff]/25 bg-[#4f6bff]/[0.08] px-5 py-4">
              <b className="text-sm">Fokus {W} lalu: bagaimana hasilnya?</b>
              <div className="mt-2 flex flex-col gap-1.5">
                {prevGoals.map((g, i) => (
                  <label key={i} className="flex cursor-pointer items-center gap-2.5 text-[13.5px]"><input type="checkbox" checked={g.done} onChange={() => togglePrev(i)} className="h-4 w-4 accent-[#4f6bff]" /><span className={g.done ? "line-through opacity-60" : ""}>{g.text}</span></label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
            <div className={cn(PANEL, "p-5 flex flex-col gap-2")}><span className={LABEL}>Net P&amp;L</span><b className={cn("font-mono text-2xl tracking-[-0.03em]", k.net > 0 ? WIN : k.net < 0 ? LOSS : "")}>{money(k.net)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{delta === null ? `tanpa pembanding ${W} lalu` : `${delta >= 0 ? "naik" : "turun"} ${Math.abs(delta)}% vs ${W} lalu`}</span></div>
            <div className={cn(PANEL, "p-5 flex flex-col gap-2")}><span className={LABEL}>Win rate</span><b className="font-mono text-2xl tracking-[-0.03em]">{k.trades ? `${Math.round((k.wins / k.trades) * 100)}%` : "—"}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{k.wins} menang · {k.losses} kalah</span></div>
            <div className={cn(PANEL, "p-5 flex flex-col gap-2")}><span className={LABEL}>Total trade</span><b className="font-mono text-2xl tracking-[-0.03em]">{k.trades}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{k.tradeDays} hari trading</span></div>
            <HoverTip block className="h-full" side="bottom" title="Skor disiplin" rows={[{ label: "Trade direview", value: `${k.reviewed} dari ${k.trades}` }]} note="Rata-rata skor checklist berbobot. Target 80%.">
              <div className={cn(PANEL, "h-full p-5 flex flex-col gap-2")}><span className={LABEL}>Skor disiplin</span><b className={cn("font-mono text-2xl tracking-[-0.03em]", k.avgScore === null ? "" : k.avgScore >= 80 ? WIN : k.avgScore >= 60 ? "text-amber-600 dark:text-[#facc15]" : LOSS)}>{k.avgScore === null ? "—" : `${k.avgScore}%`}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{k.avgScore === null ? "belum ada trade direview" : k.avgScore >= 80 ? "target 80% tercapai" : "di bawah target 80%"}</span></div>
            </HoverTip>
            <div className={cn(PANEL, "p-5 flex flex-col gap-2")}><span className={LABEL}>Biaya kesalahan</span><b className={cn("font-mono text-2xl tracking-[-0.03em]", k.errorLoss < 0 ? LOSS : "")}>{money(k.errorLoss)}</b><span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{k.errorTrades} trade bertag kesalahan</span></div>
          </div>

          <div className={cn(PANEL, "p-[22px] flex flex-col gap-3.5")}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={H2}>Per hari</h2><span className="flex items-center gap-1.5 text-xs text-muted-foreground dark:text-[#8a94c4]"><span className="inline-block h-2 w-2 rounded-full bg-[#9db0ff]" />ada catatan harian</span></div>
            {isM && <div className="grid grid-cols-7 gap-2 text-center">{DAY.map((n) => <span key={n} className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground dark:text-[#8a94c4]">{n}</span>)}</div>}
            <div className={cn("grid grid-cols-7", isM ? "gap-2" : "gap-2.5")}>
              {isM && Array.from({ length: (new Date(d.week + "T00:00:00Z").getUTCDay() + 6) % 7 }).map((_, i) => <div key={`pad${i}`} aria-hidden />)}
              {d.days.map((x: any, i: number) => {
                const has = x.count > 0;
                const col = isM ? (new Date(x.date + "T00:00:00Z").getUTCDay() + 6) % 7 : i;
                const dayNo = isM ? String(+x.date.slice(8)) : `${DAY[i]} ${x.date.slice(8)}`;
                return (
                  <HoverTip key={x.date} block className="h-full" side="top" align={col < 2 ? "left" : col > 4 ? "right" : "center"} title={fmtD(x.date, { weekday: "long", day: "numeric", month: "long" })} rows={has ? [{ label: "P&L", value: money(x.pnl), tone: x.pnl >= 0 ? "win" : "loss" }, { label: "Trade", value: String(x.count) }, ...(x.hasNote ? [{ label: "Catatan", value: "Ada", tone: "muted" as const }] : [])] : [{ label: "Status", value: "tidak ada trade", tone: "muted" }]}>
                    <div className={cn("relative flex h-full flex-col gap-1 rounded-[14px] border", isM ? "min-h-[64px] p-2" : "min-h-[88px] p-3 gap-1.5", !has ? "border-[#7a8cff]/12 bg-secondary/20 dark:bg-white/[0.02]" : x.pnl >= 0 ? "border-emerald-400/40 bg-emerald-500/15" : "border-red-400/40 bg-red-500/15")}>
                      {x.hasNote && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#9db0ff] shadow-[0_0_6px_rgba(157,176,255,0.9)]" />}
                      <span className={cn("text-xs font-bold", !has ? "text-muted-foreground dark:text-[#8a94c4]" : x.pnl >= 0 ? WIN : LOSS)}>{dayNo}</span>
                      <b className={cn("mt-auto font-mono", isM ? "text-[11.5px]" : "text-[13px]", !has ? "text-muted-foreground/60" : x.pnl >= 0 ? WIN : LOSS)}>{has ? (isM ? `${x.pnl > 0 ? "+" : ""}${compact.format(x.pnl)}` : money(x.pnl)) : "—"}</b>
                      {has && !isM && <span className="text-[11px] text-muted-foreground dark:text-[#8a94c4]">{x.count} trade</span>}
                    </div>
                  </HoverTip>
                );
              })}
            </div>
          </div>

          {isM && d.weeks?.length > 0 && (
            <div className={cn(PANEL, "p-[22px] flex flex-col gap-3.5")}>
              <div><h2 className={H2}>Per minggu</h2><p className={cn(CAP, "mt-1")}>Hasil tiap minggu dalam bulan ini</p></div>
              {(() => {
                const mx = Math.max(1, ...d.weeks.map((w: any) => Math.abs(w.pnl)));
                return d.weeks.map((w: any) => (
                  <div key={w.start} className="flex items-center gap-3">
                    <span className="w-[112px] shrink-0 text-[13px] font-bold">{fmtD(w.start, { day: "numeric", month: "short" })} – {fmtD(addDaysStr(w.start, 6), { day: "numeric", month: "short" })}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary dark:bg-white/[0.07]">{w.count > 0 && <div className={cn("h-2.5 rounded-full", w.pnl >= 0 ? "bg-gradient-to-r from-[#22c55e] to-[#4ade80]" : "bg-gradient-to-r from-[#dc2626] to-[#f87171]")} style={{ width: `${Math.max(4, (Math.abs(w.pnl) / mx) * 100)}%` }} />}</div>
                    <span className="w-14 shrink-0 text-right text-xs text-muted-foreground dark:text-[#8a94c4]">{w.count} trade</span>
                    <b className={cn("min-w-[104px] text-right font-mono text-[13px]", w.count === 0 ? "text-muted-foreground/60" : w.pnl >= 0 ? WIN : LOSS)}>{w.count ? money(w.pnl) : "—"}</b>
                  </div>
                ));
              })()}
            </div>
          )}

          {empty && (
            <div className={cn(PANEL, "flex flex-col items-center gap-2 p-8 text-center")}>
              <b>Belum ada trade tertutup {W} ini</b>
              <Link href="/trades" className="text-sm font-bold text-[#3b57e8] hover:underline dark:text-[#9db0ff]">Buka Trade Log</Link>
            </div>
          )}

          {!empty && (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{shotCard(d.best, "win")}{shotCard(d.worst, "loss")}</div>
              {k.reviewed < k.trades && (
                <p className="-mt-1 rounded-xl border border-[#7a8cff]/20 bg-[#4f6bff]/[0.06] px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground dark:text-[#aab3df]">
                  <b className="text-foreground dark:text-[#d6dcff]">Cara review:</b> klik trade di Trade Log (atau tombol Review sekarang). Pilih setup, centang aturan yang kamu patuhi, tandai kesalahan, tambah screenshot. Skor disiplin = persen aturan yang dipatuhi (Wajib bobot 3, Penting 2, Opsional 1), jadi muncul di sini setelah trade direview. {k.reviewed} dari {k.trades} trade sudah direview.
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className={cn(PANEL, "p-[22px] flex flex-col gap-4")}>
                  <div><h2 className={H2}>Sesi paling profit</h2><p className={cn(CAP, "mt-1")}>Berdasarkan sesi yang tercatat di trade</p></div>
                  {d.sessions.map((s: any) => (
                    <div key={s.name} className="flex items-center gap-3">
                      <span className="w-[84px] truncate text-[13px] font-bold">{SESSION[s.name] ?? s.name}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary dark:bg-white/[0.07]"><div className={cn("h-2.5 rounded-full", s.pnl >= 0 ? "bg-gradient-to-r from-[#22c55e] to-[#4ade80]" : "bg-gradient-to-r from-[#dc2626] to-[#f87171]")} style={{ width: `${Math.max(4, (Math.abs(s.pnl) / maxSess) * 100)}%` }} /></div>
                      <b className={cn("min-w-[96px] text-right font-mono text-[13px]", s.pnl >= 0 ? WIN : LOSS)}>{money(s.pnl)}</b>
                    </div>
                  ))}
                </div>
                <div className={cn(PANEL, "p-[22px] flex flex-col gap-3")}>
                  <div><h2 className={H2}>Kesalahan {W} ini</h2><p className={cn(CAP, "mt-1")}>Tag yang dipilih dan aturan yang dilanggar</p></div>
                  {d.mistakes.length === 0 ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">{k.reviewed === 0 ? `Belum ada trade yang direview ${W} ini.` : "Tidak ada tag kesalahan. Bagus."}</p> : (
                    <div className="flex flex-wrap gap-2">{d.mistakes.map((m: any) => <span key={m.name} className="inline-flex h-[30px] items-center rounded-full border border-red-400/45 bg-red-400/15 px-3 text-[12.5px] font-bold text-red-700 dark:text-[#fecaca]">{m.name} · {m.n}×</span>)}</div>
                  )}
                  {d.rulesViolated.length > 0 && (
                    <div className="mt-1 flex flex-col">
                      <span className={cn(LABEL, "mb-1")}>Aturan paling sering dilanggar</span>
                      {d.rulesViolated.map((r: any) => <div key={r.title} className="flex justify-between gap-3 border-t border-border/60 py-2.5 text-[13.5px] font-semibold dark:border-[#7a8cff]/12"><span>{r.title}</span><b className="font-mono text-red-600 dark:text-[#f87171]">{r.n} trade</b></div>)}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <div className={cn(PANEL, "p-[22px] flex flex-col gap-1")}>
            <div className="mb-2"><h2 className={H2}>Catatan harian</h2><p className={cn(CAP, "mt-1")}>Diambil otomatis dari notes di kalender</p></div>
            {d.notes.length === 0 ? <p className="text-sm text-muted-foreground dark:text-[#8a94c4]">Belum ada catatan {W} ini. Tulis lewat popup tanggal di kalender.</p> : d.notes.map((n: any) => (
              <div key={n.date} className="flex gap-4 border-t border-border/60 py-3 dark:border-[#7a8cff]/12"><span className="w-[84px] shrink-0 font-mono text-[12.5px] font-bold text-[#3b57e8] dark:text-[#9db0ff]">{fmtD(n.date, { weekday: "short", day: "numeric", month: "short" })}</span><p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/85 dark:text-[#c3cbf0]">{n.note}</p></div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className={cn(PANEL, "p-[22px] flex flex-col gap-3")}>
              <div><h2 className={H2}>Pelajaran {W} ini</h2><p className={cn(CAP, "mt-1")}>Tulis sendiri. Ini bagian terpenting dari review.</p></div>
              <textarea value={lesson} maxLength={6000} rows={6} onChange={(e) => onLesson(e.target.value)} onBlur={() => { if (timer.current) { clearTimeout(timer.current); timer.current = null; persist({ lesson, goals }); } }} placeholder="Apa yang berjalan baik, apa yang berulang, apa yang akan diubah?" aria-label={`Pelajaran ${W} ini`} className="w-full resize-y rounded-xl border border-border bg-secondary/40 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-[#4f6bff] focus:ring-2 focus:ring-[#4f6bff]/30 dark:border-[#7a8cff]/30 dark:bg-white/5" />
              <span className="text-xs text-muted-foreground dark:text-[#8a94c4]">{status || "Tersimpan otomatis"}</span>
            </div>
            <div className={cn(PANEL, "p-[22px] flex flex-col gap-3")}>
              <div><h2 className={H2}>Fokus {W} depan</h2><p className={cn(CAP, "mt-1")}>Maksimal tiga hal. Muncul lagi di review berikutnya.</p></div>
              {goals.map((g, i) => (
                <div key={i} className="flex items-center gap-2.5 rounded-xl border border-[#7a8cff]/18 bg-secondary/30 px-3.5 py-3 text-sm font-semibold dark:bg-white/[0.04]">
                  <span className="flex-1">{g.text}</span>
                  <button type="button" aria-label="Hapus fokus" onClick={() => saveGoals(goals.filter((_, j) => j !== i))} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-400/10 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              {goals.length < 3 && (
                <form onSubmit={(e) => { e.preventDefault(); addGoal(); }} className="flex gap-2">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={140} placeholder="Tambah fokus, mis. Jangan geser SL sebelum 1R" aria-label="Tambah fokus" className="h-11 min-w-0 flex-1 rounded-xl border border-dashed border-[#7a8cff]/45 bg-transparent px-3.5 text-sm outline-none focus:border-[#4f6bff]" />
                  <button type="submit" aria-label="Tambah" className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#7a8cff]/40 text-[#3b57e8] hover:bg-[#4f6bff]/10 dark:text-[#9db0ff]"><Plus className="h-4 w-4" /></button>
                </form>
              )}
            </div>
          </div>

          <LessonHistory accountId={accountId} mode={mode} currentKey={key} reloadKey={hv} onOpen={(k) => { if (isM) setMonth(k); else setWeek(k); window.scrollTo?.({ top: 0 }); document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" }); }} />
        </>
      )}
      {zoom && (
        <div className="fixed inset-0 z-[200] flex cursor-zoom-out items-center justify-center bg-black/85 p-4" onClick={() => setZoom(null)} role="dialog" aria-label="Screenshot">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Screenshot" className="max-h-full max-w-full rounded-xl" />
        </div>
      )}
      {reviewTrade && <TradeReviewModal trade={reviewTrade} onClose={() => setReviewTrade(null)} onSaved={() => { load(true); }} />}
    </div>
  );
}
