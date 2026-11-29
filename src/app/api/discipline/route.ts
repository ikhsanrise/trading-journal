import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { addDaysStr, mondayOf, parseJson, RuleLite } from "@/lib/review-shared";

export const dynamic = "force-dynamic";

// GET ?from=yyyy-MM-dd&to=yyyy-MM-dd&accountId=...  (berdasarkan tanggal keluar, sama seperti kalender)
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from"), to = sp.get("to"), accountId = sp.get("accountId");

  const accounts = await prisma.tradingAccount.findMany({ where: { userId: uid }, select: { id: true } });
  const ids = accounts.map((a) => a.id);
  const where: any = { accountId: accountId && ids.includes(accountId) ? accountId : { in: ids }, status: { in: ["closed", "CLOSED"] } };
  if (from || to) {
    where.exitDate = {};
    if (from) where.exitDate.gte = new Date(from + "T00:00:00.000Z");
    if (to) where.exitDate.lte = new Date(to + "T23:59:59.999Z");
  }
  const trades = await prisma.trade.findMany({ where, select: { id: true, pnl: true, exitDate: true, entryDate: true } });
  const tradeIds = trades.map((t) => t.id);
  const reviews = tradeIds.length ? await prisma.tradeReview.findMany({ where: { userId: uid, tradeId: { in: tradeIds } } }) : [];
  const revBy = new Map(reviews.map((r) => [r.tradeId, r]));

  const grp = () => ({ n: 0, pnl: 0, wins: 0 });
  const ok = grp(), bad = grp();
  const mistakeCost = new Map<string, { n: number; loss: number; pnl: number }>();
  const ruleViol = new Map<string, { title: string; viol: number; total: number }>();
  const weekly = new Map<string, { sum: number; n: number }>();
  let scoreSum = 0, scoreN = 0, errorLoss = 0, errorN = 0;

  for (const t of trades) {
    const rv = revBy.get(t.id);
    if (!rv) continue;
    const pnl = t.pnl ?? 0;
    const g = rv.violated ? bad : ok;
    if (rv.score !== null) { g.n++; g.pnl += pnl; if (pnl > 0) g.wins++; scoreSum += rv.score; scoreN++; }
    const wk = mondayOf((t.exitDate ?? t.entryDate).toISOString().slice(0, 10));
    if (rv.score !== null) { const e = weekly.get(wk) ?? { sum: 0, n: 0 }; e.sum += rv.score; e.n++; weekly.set(wk, e); }
    const mistakes = parseJson<string[]>(rv.mistakes, []);
    if (mistakes.length) { errorN++; if (pnl < 0) errorLoss += pnl; }
    for (const m of mistakes) {
      const e = mistakeCost.get(m) ?? { n: 0, loss: 0, pnl: 0 };
      e.n++; e.pnl += pnl; if (pnl < 0) e.loss += pnl;
      mistakeCost.set(m, e);
    }
    const snap = parseJson<RuleLite[]>(rv.ruleSnapshot, []);
    const checks = parseJson<Record<string, boolean>>(rv.ruleChecks, {});
    for (const r of snap) {
      const e = ruleViol.get(r.title) ?? { title: r.title, viol: 0, total: 0 };
      e.total++; if (!checks[r.id]) e.viol++;
      ruleViol.set(r.title, e);
    }
  }

  // 8 minggu terakhir (berakhir di minggu sekarang atau minggu "to")
  const endWeek = mondayOf(to ?? new Date().toISOString().slice(0, 10));
  const weeks = Array.from({ length: 8 }, (_, i) => addDaysStr(endWeek, -7 * (7 - i)));
  const r1 = (v: number) => Math.round(v * 100) / 100;

  return NextResponse.json({
    totalClosed: trades.length,
    reviewed: reviews.length,
    avgScore: scoreN ? Math.round(scoreSum / scoreN) : null,
    disciplined: { n: ok.n, pnl: r1(ok.pnl), winRate: ok.n ? Math.round((ok.wins / ok.n) * 100) : null, avg: ok.n ? r1(ok.pnl / ok.n) : null },
    violating: { n: bad.n, pnl: r1(bad.pnl), winRate: bad.n ? Math.round((bad.wins / bad.n) * 100) : null, avg: bad.n ? r1(bad.pnl / bad.n) : null },
    errorTrades: errorN,
    errorLoss: r1(errorLoss),
    mistakes: Array.from(mistakeCost.entries()).map(([name, v]) => ({ name, n: v.n, loss: r1(v.loss), pnl: r1(v.pnl) })).sort((a, b) => a.loss - b.loss),
    rules: Array.from(ruleViol.values()).filter((r) => r.viol > 0).map((r) => ({ title: r.title, viol: r.viol, total: r.total, pct: Math.round((r.viol / r.total) * 100) })).sort((a, b) => b.pct - a.pct).slice(0, 6),
    weekly: weeks.map((w) => { const e = weekly.get(w); return { week: w, score: e ? Math.round(e.sum / e.n) : null, n: e?.n ?? 0 }; }),
  });
}
