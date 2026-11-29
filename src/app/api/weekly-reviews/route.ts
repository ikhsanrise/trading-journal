import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { addDaysStr, mondayOf, parseJson } from "@/lib/review-shared";

export const dynamic = "force-dynamic";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET ?week=yyyy-MM-dd[&accountId=...]  → ringkasan minggu (Senin–Minggu, berdasarkan tanggal keluar) + review tersimpan
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const sp = new URL(req.url).searchParams;
  const wkRaw = sp.get("week");
  const week = mondayOf(wkRaw && DATE_RE.test(wkRaw) ? wkRaw : new Date().toISOString().slice(0, 10));
  const weekEnd = addDaysStr(week, 6);
  const prevWeek = addDaysStr(week, -7);
  const accountId = sp.get("accountId");

  const accounts = await prisma.tradingAccount.findMany({ where: { userId: uid }, select: { id: true, currency: true } });
  const ids = accounts.map((a) => a.id);
  const scope = accountId && ids.includes(accountId) ? accountId : { in: ids };
  const closed = { status: { in: ["closed", "CLOSED"] } };
  const range = (a: string, b: string) => ({ gte: new Date(a + "T00:00:00.000Z"), lte: new Date(b + "T23:59:59.999Z") });

  const [trades, prevTrades, saved, prevSaved, notes] = await Promise.all([
    prisma.trade.findMany({ where: { accountId: scope, ...closed, exitDate: range(week, weekEnd) }, include: { setup: { select: { name: true } } }, orderBy: { exitDate: "asc" } }),
    prisma.trade.findMany({ where: { accountId: scope, ...closed, exitDate: range(prevWeek, addDaysStr(week, -1)) }, select: { pnl: true } }),
    prisma.weeklyReview.findUnique({ where: { userId_weekStart: { userId: uid, weekStart: week } } }),
    prisma.weeklyReview.findUnique({ where: { userId_weekStart: { userId: uid, weekStart: prevWeek } } }),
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
  for (const s of shots) if (!shotBy.has(s.tradeId)) shotBy.set(s.tradeId, s.url);

  const r1 = (v: number) => Math.round(v * 100) / 100;
  const pnlOf = (t: { pnl: number | null }) => t.pnl ?? 0;
  const net = trades.reduce((s, t) => s + pnlOf(t), 0);
  const prevNet = prevTrades.reduce((s, t) => s + pnlOf(t), 0);
  const wins = trades.filter((t) => pnlOf(t) > 0).length;

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysStr(week, i);
    const list = trades.filter((t) => (t.exitDate ?? t.entryDate).toISOString().slice(0, 10) === date);
    return { date, pnl: r1(list.reduce((s, t) => s + pnlOf(t), 0)), count: list.length, hasNote: notes.some((n) => n.date === date) };
  });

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
      setup: t.setup?.name ?? null, score: rv?.score ?? null, mistakes: parseJson<string[]>(rv?.mistakes, []), shot: shotBy.get(t.id) ?? null,
    };
  };
  const sorted = [...trades].sort((a, b) => pnlOf(b) - pnlOf(a));

  return NextResponse.json({
    week, weekEnd, currency: accounts[0]?.currency ?? "USD",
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
  if (typeof b.week !== "string" || !DATE_RE.test(b.week)) return NextResponse.json({ error: "Minggu tidak valid" }, { status: 400 });
  const week = mondayOf(b.week);
  const lesson = typeof b.lesson === "string" ? b.lesson.trim().slice(0, 6000) : undefined; // undefined = biarkan yang lama
  const goals = (Array.isArray(b.goals) ? b.goals : []).map((g: any) => ({ text: String(g.text ?? "").trim().slice(0, 140), done: !!g.done })).filter((g: any) => g.text).slice(0, 5);
  await prisma.weeklyReview.upsert({
    where: { userId_weekStart: { userId: uid, weekStart: week } },
    create: { userId: uid, weekStart: week, lesson: lesson || null, goals: JSON.stringify(goals) },
    update: { ...(lesson !== undefined && { lesson: lesson || null }), goals: JSON.stringify(goals) },
  });
  return NextResponse.json({ ok: true });
}
