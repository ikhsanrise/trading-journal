import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";

export const dynamic = "force-dynamic";

const BUCKETS = [
  { key: "lt5", label: "< 5 menit", max: 5 },
  { key: "5to30", label: "5–30 menit", max: 30 },
  { key: "30to120", label: "30 menit – 2 jam", max: 120 },
  { key: "2hto1d", label: "2 jam – 1 hari", max: 1440 },
  { key: "gt1d", label: "> 1 hari", max: Infinity },
];
const r2 = (v: number) => Math.round(v * 100) / 100;

// GET ?accountId=... → expectancy dalam R, streak menang/kalah, perilaku setelah loss, hasil per durasi hold
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const accountId = new URL(req.url).searchParams.get("accountId");
  const acc = accountId ? await prisma.tradingAccount.findFirst({ where: { id: accountId, userId: uid }, select: { id: true } }) : null;
  if (!acc) return NextResponse.json({ error: "Akun tidak ditemukan" }, { status: 404 });

  const trades = await prisma.trade.findMany({
    where: { accountId: acc.id, status: { in: ["closed", "CLOSED"] }, exitDate: { not: null } },
    select: { entryDate: true, exitDate: true, pnl: true, rMultiple: true },
    orderBy: { exitDate: "asc" },
  });

  // expectancy dalam R
  const rs = trades.map((t) => t.rMultiple).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const totalR = rs.reduce((s, v) => s + v, 0);
  const expectancyR = rs.length ? totalR / rs.length : null;

  // streak (impas diabaikan: tidak memutus dan tidak menambah)
  let maxWin = 0, maxLoss = 0, run = 0, runType: "win" | "loss" | null = null, lossStreaks3 = 0;
  for (const t of trades) {
    const p = t.pnl ?? 0;
    if (p === 0) continue;
    const type = p > 0 ? "win" : "loss";
    if (type === runType) run += 1; else { run = 1; runType = type; }
    if (type === "win") maxWin = Math.max(maxWin, run);
    else { maxLoss = Math.max(maxLoss, run); if (run === 3) lossStreaks3 += 1; }
  }
  const current = runType ? { type: runType, len: run } : null;

  // perilaku setelah loss
  let aN = 0, aWins = 0, aNet = 0, bN = 0, bWins = 0, bNet = 0, prev: number | null = null;
  for (const t of trades) {
    const p = t.pnl ?? 0;
    if (prev !== null && prev < 0) { aN++; if (p > 0) aWins++; aNet += p; } else if (prev !== null) { bN++; if (p > 0) bWins++; bNet += p; }
    prev = p;
  }

  // hasil per durasi hold
  const hold = BUCKETS.map((b) => ({ key: b.key, label: b.label, n: 0, wins: 0, net: 0, rSum: 0, rN: 0 }));
  for (const t of trades) {
    const mins = ((t.exitDate as Date).getTime() - t.entryDate.getTime()) / 60000;
    const i = BUCKETS.findIndex((b) => mins < b.max);
    const h = hold[i < 0 ? hold.length - 1 : i];
    const p = t.pnl ?? 0;
    h.n++; if (p > 0) h.wins++; h.net += p;
    if (typeof t.rMultiple === "number") { h.rSum += t.rMultiple; h.rN++; }
  }

  return NextResponse.json({
    sample: trades.length,
    r: { expectancy: expectancyR === null ? null : r2(expectancyR), total: r2(totalR), n: rs.length },
    streak: { maxWin, maxLoss, current, lossStreaks3 },
    afterLoss: { n: aN, winRate: aN ? Math.round((aWins / aN) * 100) : null, net: r2(aNet), avg: aN ? r2(aNet / aN) : null, otherN: bN, otherWinRate: bN ? Math.round((bWins / bN) * 100) : null, otherAvg: bN ? r2(bNet / bN) : null },
    hold: hold.map((h) => ({ key: h.key, label: h.label, n: h.n, winRate: h.n ? Math.round((h.wins / h.n) * 100) : null, net: r2(h.net), avgR: h.rN ? r2(h.rSum / h.rN) : null })),
  });
}
