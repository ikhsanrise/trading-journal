import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { addDaysStr, isMonthKey, monthBounds, parseJson } from "@/lib/review-shared";

export const dynamic = "force-dynamic";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET ?kind=week|month &current=<kunci periode yang sedang dibuka> [&accountId=...]
// → daftar pelajaran & fokus dari periode-periode sebelumnya (terbaru dulu), lengkap dengan P&L periodenya.
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const sp = new URL(req.url).searchParams;
  const isMonth = sp.get("kind") === "month";
  const current = sp.get("current") ?? "";
  const accountId = sp.get("accountId");

  const rows = await prisma.weeklyReview.findMany({ where: { userId: uid }, orderBy: { weekStart: "desc" } });
  const picked = rows
    .filter((r) => (isMonth ? isMonthKey(r.weekStart) : DATE_RE.test(r.weekStart)) && r.weekStart !== current)
    .map((r) => ({ key: r.weekStart, lesson: (r.lesson ?? "").trim(), goals: parseJson<{ text: string; done: boolean }[]>(r.goals, []) }))
    .filter((r) => r.lesson || r.goals.length)
    .slice(0, 100);

  const acc = accountId ? await prisma.tradingAccount.findFirst({ where: { id: accountId, userId: uid }, select: { id: true, currency: true } }) : null;
  const ranges = picked.map((r) => (isMonth ? monthBounds(r.key) : { from: r.key, to: addDaysStr(r.key, 6) }));
  let trades: { exitDate: Date | null; pnl: number | null }[] = [];
  if (acc && picked.length) {
    const min = ranges.reduce((m, r) => (r.from < m ? r.from : m), ranges[0].from);
    const max = ranges.reduce((m, r) => (r.to > m ? r.to : m), ranges[0].to);
    trades = await prisma.trade.findMany({
      where: { accountId: acc.id, status: { in: ["closed", "CLOSED"] }, exitDate: { gte: new Date(min + "T00:00:00.000Z"), lt: new Date(addDaysStr(max, 1) + "T00:00:00.000Z") } },
      select: { exitDate: true, pnl: true },
    });
  }
  const items = picked.map((r, i) => {
    const { from, to } = ranges[i];
    let pnl = 0, count = 0;
    for (const t of trades) {
      if (!t.exitDate) continue;
      const d = t.exitDate.toISOString().slice(0, 10);
      if (d >= from && d <= to) { pnl += t.pnl ?? 0; count++; }
    }
    return { ...r, from, to, pnl: acc ? Math.round(pnl * 100) / 100 : null, count: acc ? count : null };
  });
  return NextResponse.json({ currency: acc?.currency ?? "USD", items });
}
