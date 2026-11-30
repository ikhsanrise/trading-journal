import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { addDaysStr, mondayOf } from "@/lib/review-shared";

export const dynamic = "force-dynamic";

const pos = (v: unknown) => { const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) && n > 0 ? n : null; };

async function ownAccount(uid: string, accountId: string | null) {
  if (!accountId) return null;
  return prisma.tradingAccount.findFirst({ where: { id: accountId, userId: uid }, select: { id: true, currency: true } });
}

// GET ?accountId=... → batas tersimpan + pemakaian hari ini/minggu ini + tanggal yang melewati batas (62 hari terakhir)
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const acc = await ownAccount(uid, new URL(req.url).searchParams.get("accountId"));
  if (!acc) return NextResponse.json({ error: "Akun tidak ditemukan" }, { status: 404 });

  const today = new Date().toISOString().slice(0, 10);
  const weekStart = mondayOf(today);
  const from = addDaysStr(today, -62);
  const [limit, trades] = await Promise.all([
    prisma.riskLimit.findUnique({ where: { userId_accountId: { userId: uid, accountId: acc.id } } }),
    prisma.trade.findMany({
      where: { accountId: acc.id, status: { in: ["closed", "CLOSED"] }, exitDate: { gte: new Date(from + "T00:00:00.000Z") } },
      select: { exitDate: true, pnl: true },
    }),
  ]);

  const byDay = new Map<string, { pnl: number; n: number }>();
  for (const t of trades) {
    if (!t.exitDate) continue;
    const d = t.exitDate.toISOString().slice(0, 10);
    const r = byDay.get(d) ?? { pnl: 0, n: 0 };
    r.pnl += t.pnl ?? 0; r.n += 1; byDay.set(d, r);
  }
  const breachDays: string[] = [];
  if (limit) {
    for (const [d, r] of byDay) {
      if ((limit.dailyMaxLoss && r.pnl <= -limit.dailyMaxLoss) || (limit.dailyMaxTrades && r.n > limit.dailyMaxTrades)) breachDays.push(d);
    }
  }
  let weekPnl = 0;
  for (const [d, r] of byDay) if (d >= weekStart && d <= today) weekPnl += r.pnl;
  const t0 = byDay.get(today) ?? { pnl: 0, n: 0 };

  return NextResponse.json({
    currency: acc.currency,
    limit: limit ? { dailyMaxLoss: limit.dailyMaxLoss, weeklyMaxLoss: limit.weeklyMaxLoss, dailyMaxTrades: limit.dailyMaxTrades } : null,
    today: { pnl: Math.round(t0.pnl * 100) / 100, count: t0.n },
    week: { pnl: Math.round(weekPnl * 100) / 100 },
    breachDays: breachDays.sort(),
  });
}

// PUT { accountId, dailyMaxLoss, weeklyMaxLoss, dailyMaxTrades } — semua kosong = hapus batas
export async function PUT(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const b = await req.json();
  const acc = await ownAccount(uid, typeof b.accountId === "string" ? b.accountId : null);
  if (!acc) return NextResponse.json({ error: "Akun tidak ditemukan" }, { status: 404 });
  const dailyMaxLoss = pos(b.dailyMaxLoss), weeklyMaxLoss = pos(b.weeklyMaxLoss);
  const tr = pos(b.dailyMaxTrades), dailyMaxTrades = tr ? Math.round(tr) : null;
  if (dailyMaxLoss === null && weeklyMaxLoss === null && dailyMaxTrades === null) {
    await prisma.riskLimit.deleteMany({ where: { userId: uid, accountId: acc.id } });
    return NextResponse.json({ ok: true, limit: null });
  }
  await prisma.riskLimit.upsert({
    where: { userId_accountId: { userId: uid, accountId: acc.id } },
    create: { userId: uid, accountId: acc.id, dailyMaxLoss, weeklyMaxLoss, dailyMaxTrades },
    update: { dailyMaxLoss, weeklyMaxLoss, dailyMaxTrades },
  });
  return NextResponse.json({ ok: true });
}
