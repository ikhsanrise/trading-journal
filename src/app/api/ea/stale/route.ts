import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/ea-server";

export const dynamic = "force-dynamic";
const STALE_DAYS = 7;

// GET → akun EA yang belum diunggah laporannya >= 7 hari (atau belum pernah)
export async function GET() {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const accounts = await prisma.eaAccount.findMany({ where: { userId: uid }, select: { id: true, name: true } });
  if (!accounts.length) return NextResponse.json({ stale: [], total: 0, days: STALE_DAYS });
  const ups = await prisma.eaUpload.groupBy({ by: ["eaAccountId"], where: { eaAccountId: { in: accounts.map((a) => a.id) } }, _max: { createdAt: true } });
  const last = new Map(ups.map((u) => [u.eaAccountId, u._max.createdAt]));
  const now = Date.now();
  const stale = accounts
    .map((a) => { const l = last.get(a.id); return { id: a.id, name: a.name, days: l ? Math.floor((now - l.getTime()) / 86400000) : null }; })
    .filter((a) => a.days === null || a.days >= STALE_DAYS);
  return NextResponse.json({ stale, total: accounts.length, days: STALE_DAYS });
}
