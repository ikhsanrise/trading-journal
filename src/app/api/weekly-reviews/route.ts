import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { addDaysStr, addMonthsStr, isMonthKey, mondayOf, monthBounds, parseJson } from "@/lib/review-shared";
import { shotUrl } from "@/lib/shot-url";

export const dynamic = "force-dynamic";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET ?week=yyyy-MM-dd | ?month=yyyy-MM [&accountId=...]
// → ringkasan periode (Senin–Minggu atau satu bulan, berdasarkan tanggal keluar) + review tersimpan.
// Review bulanan disimpan di tabel yang sama dengan kunci "yyyy-MM" pada kolom weekStart.
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const sp = new URL(req.url).searchParams;
  const monthRaw = sp.get("month");
  const isMonth = isMonthKey(monthRaw);
  const wkRaw = sp.get("week");
  const today = new Date().toISOString().slice(0, 10);
  let week: string, weekEnd: string, prevFrom: string, prevTo: string, prevKey: string;
  if (isMonth) {
    ({ from: week, to: weekEnd } = monthBounds(monthRaw));
    prevKey = addMonthsStr(monthRaw, -1);
    ({ from: prevFrom, to: prevTo } = monthBounds(prevKey));
  } else {
    week = mondayOf(wkRaw && DATE_RE.test(wkRaw) ? wkRaw : today);
    weekEnd = addDaysStr(week, 6);
    prevFrom = addDaysStr(week, -7); prevTo = addDaysStr(week, -1); prevKey = prevFrom;
  }
  const key = isMonth ? (monthRaw as string) : week;
  const accountId = sp.get("accountId");

  const accounts = await prisma.tradingAccount.findMany({ where: { userId: uid }, select: { id: true, currency: true } });
  const ids = accounts.map((a) => a.id);
  const scope = accountId && ids.includes(accountId) ? accountId : { in: ids };
  const closed = { status: { in: ["closed", "CLOSED"] } };
  const range = (a: string, b: string) => ({ gte: new Date(a + "T00:00:00.000Z"), lte: new Date(b + "T23:59:59.999Z") });

  const [trades, prevTrades, saved, prevSaved, notes] = await Promise.all([
    prisma.trade.findMany({ where: { accountId: scope, ...closed, exitDate: range(week, weekEnd) }, include: { setup: { select: { name: true } } }, orderBy: { exitDate: "asc" } }),
    prisma.trade.findMany({ where: { accountId: scope, ...closed, exitDate: range(prevFrom, prevTo) }, select: { pnl: true } }),
    prisma.weeklyReview.findUnique({ where: { userId_weekStart: { userId: uid, weekStart: key } } }),
    prisma.weeklyReview.findUnique({ where: { userId_weekStart: { userId: uid, weekStart: prevKey } } }),
    prisma.dayNote.findMany({ where: { userId: uid, date: { gte: week, lte: weekEnd } }, orderBy: { date: "asc" } }),
  ]);
  const tradeIds = trades.map((t) => t.id);
  const [reviews, shots] = tradeIds.length
    ? await Promise.all([
        prisma.tradeReview.findMany({ where: { userId: uid, tradeId: { in: tradeIds } } }),
        prisma.tradeShot.findMany({ where: { userId: uid, tradeId: { in: tradeIds } }, orderBy: { createdAt: "asc" } }),
      ])
    : [[], []];
  const revBy = new Map(reviews.map((r) => [r.tradeId, r]));
  const shotBy = new Map<string, string>();
  for (const s of shots) if (!shotBy.has(s.tradeId)) shotBy.set(s.tradeId, shotUrl(s));

  const r1 = (v: number) => Math.round(v * 100) / 100;
  const pnlOf = (t: { pnl: number | null }) => t.pnl ?? 0;
  const net = trades.reduce((s, t) => s + pnlOf(t), 0);
  const prevNet = prevTrades.reduce((s, t) => s + pnlOf(t), 0);
  const wins = trades.filter((t) => pnlOf(t) > 0).length;

  const nDays = Math.round((Date.parse(weekEnd) - Date.parse(week)) / 86400000) + 1;
  const byDay = new Map<string, typeof trades>();
  for (const t of trades) { const dk = (t.exitDate ?? t.entryDate).toISOString().slice(0, 10); byDay.set(dk, [...(byDay.get(dk) ?? []), t]); }
  const noteDates = new Set(notes.map((n) => n.date));
  const days = Array.from({ length: nDays }, (_, i) => {
    const date = addDaysStr(week, i);
    const list = byDay.get(date) ?? [];
    return { date, pnl: r1(list.reduce((s, t) => s + pnlOf(t), 0)), count: list.length, hasNote: noteDates.has(date) };
  });
  // rincian per minggu (dipakai tampilan bulanan)
  const weekMap = new Map<string, { start: string; pnl: number; count: number }>();
  for (const d of days) {
    const ws = mondayOf(d.date);
    const w = weekMap.get(ws) ?? { start: ws, pnl: 0, count: 0 };
    w.pnl = r1(w.pnl + d.pnl); w.count += d.count; weekMap.set(ws, w);
  }
  const weeks = Array.from(weekMap.values());

  const sessions = new Map<string, number>();
  for (const t of trades) sessions.set(t.session ?? "lainnya", (sessions.get(t.session ?? "lainnya") ?? 0) + pnlOf(t));

  let scoreSum = 0, scoreN = 0, errorLoss = 0, errorN = 0;
  const mistakeCount = new Map<string, number>();
  const ruleViol = new Map<string, number>();
  for (const t of trades) {
    const rv = revBy.get(t.id);
    if (!rv) continue;
    if (rv.score !== null) { scoreSum += rv.score; scoreN++; }
    const m = parseJson<string[]>(rv.mistakes, []);
    if (m.length) { errorN++; if (pnlOf(t) < 0) errorLoss += pnlOf(t); }
    for (const x of m) mistakeCount.set(x, (mistakeCount.get(x) ?? 0) + 1);
    const snap = parseJson<{ id: string; title: string }[]>(rv.ruleSnapshot, []);
    const checks = parseJson<Record<string, boolean>>(rv.ruleChecks, {});
    for (const r of snap) if (!checks[r.id]) ruleViol.set(r.title, (ruleViol.get(r.title) ?? 0) + 1);
  }

  const card = (t: (typeof trades)[number] | undefined) => {
    if (!t) return null;
    const rv = revBy.get(t.id);
    return {
      id: t.id, symbol: t.symbol, direction: t.direction, pnl: pnlOf(t), date: (t.exitDate ?? t.entryDate).toISOString().slice(0, 10),
      trade: { id: t.id, symbol: t.symbol, direction: t.direction, entryDate: t.entryDate, exitDate: t.exitDate, entryPrice: t.entryPrice, stopLoss: t.stopLoss, takeProfit: t.takeProfit, exitPrice: t.exitPrice, lotSize: t.lotSize, pnl: t.pnl, setupId: t.setupId, setup: t.setup ? { name: t.setup.name } : null, account: { currency: accounts.find((a) => a.id === t.accountId)?.currency ?? accounts[0]?.currency ?? "USD" } },
      setup: t.setup?.name ?? null, score: rv?.score ?? null, mistakes: parseJson<string[]>(rv?.mistakes, []), shot: shotBy.get(t.id) ?? null,
    };
  };
  const sorted = [...trades].sort((a, b) => pnlOf(b) - pnlOf(a));

  return NextResponse.json({
    kind: isMonth ? "month" : "week", key, week, weekEnd, weeks, currency: accounts[0]?.currency ?? "USD",
    kpi: { net: r1(net), prevNet: r1(prevNet), trades: trades.length, wins, losses: trades.filter((t) => pnlOf(t) < 0).length, tradeDays: days.filter((d) => d.count > 0).length, avgScore: scoreN ? Math.round(scoreSum / scoreN) : null, errorLoss: r1(errorLoss), errorTrades: errorN, reviewed: reviews.length },
    days,
    best: pnlOf(sorted[0] ?? { pnl: 0 }) > 0 ? card(sorted[0]) : null,
    worst: pnlOf(sorted[sorted.length - 1] ?? { pnl: 0 }) < 0 ? card(sorted[sorted.length - 1]) : null,
    sessions: Array.from(sessions.entries()).map(([name, pnl]) => ({ name, pnl: r1(pnl) })).sort((a, b) => b.pnl - a.pnl),
    mistakes: Array.from(mistakeCount.entries()).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    rulesViolated: Array.from(ruleViol.entries()).map(([title, n]) => ({ title, n })).sort((a, b) => b.n - a.n).slice(0, 5),
    notes: notes.map((n) => ({ date: n.date, note: n.note })),
    review: { lesson: saved?.lesson ?? "", goals: parseJson<{ text: string; done: boolean }[]>(saved?.goals, []) },
    prevGoals: parseJson<{ text: string; done: boolean }[]>(prevSaved?.goals, []),
  });
}

// PUT { week, lesson, goals:[{text,done}] }
export async function PUT(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const b = await req.json();
  const okKey = isMonthKey(b.week) || (typeof b.week === "string" && DATE_RE.test(b.week));
  if (!okKey) return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 });
  const week = isMonthKey(b.week) ? b.week : mondayOf(b.week);
  const lesson = typeof b.lesson === "string" ? b.lesson.trim().slice(0, 6000) : undefined; // undefined = biarkan yang lama
  const goals = (Array.isArray(b.goals) ? b.goals : []).map((g: any) => ({ text: String(g.text ?? "").trim().slice(0, 140), done: !!g.done })).filter((g: any) => g.text).slice(0, 5);
  await prisma.weeklyReview.upsert({
    where: { userId_weekStart: { userId: uid, weekStart: week } },
    create: { userId: uid, weekStart: week, lesson: lesson || null, goals: JSON.stringify(goals) },
    update: { ...(lesson !== undefined && { lesson: lesson || null }), goals: JSON.stringify(goals) },
  });
  return NextResponse.json({ ok: true });
}
