import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId, rulesFor } from "@/lib/review-server";
import { withShotUrl } from "@/lib/shot-url";
import { DEFAULT_MISTAKES, parseJson, RuleLite, scoreChecks } from "@/lib/review-shared";

export const dynamic = "force-dynamic";

async function ownTrade(uid: string, tradeId: string) {
  return prisma.trade.findFirst({ where: { id: tradeId, account: { userId: uid } }, select: { id: true, setupId: true } });
}

// GET ?tradeId=... → { review, shots, rules, mistakeOptions }
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const tradeId = new URL(req.url).searchParams.get("tradeId") ?? "";
  const trade = tradeId ? await ownTrade(uid, tradeId) : null;
  if (!trade) return NextResponse.json({ error: "Trade tidak ditemukan" }, { status: 404 });

  const [review, shots, rules, custom] = await Promise.all([
    prisma.tradeReview.findUnique({ where: { tradeId } }),
    prisma.tradeShot.findMany({ where: { tradeId, userId: uid }, orderBy: { createdAt: "asc" } }),
    rulesFor(uid, trade.setupId ?? null),
    prisma.mistakeTag.findMany({ where: { userId: uid }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({
    review: review && review.userId === uid
      ? { ruleChecks: parseJson<Record<string, boolean>>(review.ruleChecks, {}), mistakes: parseJson<string[]>(review.mistakes, []), clean: review.clean, score: review.score, violated: review.violated, note: review.note ?? "", updatedAt: review.updatedAt }
      : null,
    shots: shots.map(withShotUrl),
    rules,
    hasSetup: !!trade.setupId,
    mistakeOptions: [...DEFAULT_MISTAKES, ...custom.map((c) => c.name).filter((n) => !DEFAULT_MISTAKES.includes(n))],
  });
}

// PUT { tradeId, ruleChecks, mistakes, clean, note }
export async function PUT(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const b = await req.json();
  const trade = typeof b.tradeId === "string" ? await ownTrade(uid, b.tradeId) : null;
  if (!trade) return NextResponse.json({ error: "Trade tidak ditemukan" }, { status: 404 });

  const rules: RuleLite[] = await rulesFor(uid, trade.setupId ?? null);
  const raw = b.ruleChecks && typeof b.ruleChecks === "object" ? b.ruleChecks : {};
  const checks: Record<string, boolean> = {};
  for (const r of rules) checks[r.id] = !!raw[r.id];
  const { score, violated } = scoreChecks(rules, checks);
  const clean = !!b.clean;
  const mistakes: string[] = clean ? [] : Array.from(new Set((Array.isArray(b.mistakes) ? b.mistakes : []).map((m: any) => String(m).trim().slice(0, 40)).filter(Boolean))).slice(0, 12) as string[];
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 4000) : "";

  const data = { ruleChecks: JSON.stringify(checks), ruleSnapshot: JSON.stringify(rules), mistakes: JSON.stringify(mistakes), clean, score, violated, note: note || null };
  const existing = await prisma.tradeReview.findUnique({ where: { tradeId: trade.id }, select: { userId: true } });
  if (existing && existing.userId !== uid) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const saved = existing
    ? await prisma.tradeReview.update({ where: { tradeId: trade.id }, data })
    : await prisma.tradeReview.create({ data: { userId: uid, tradeId: trade.id, ...data } });
  return NextResponse.json({ ok: true, score: saved.score, violated: saved.violated });
}
