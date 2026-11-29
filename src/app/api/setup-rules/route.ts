import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { parseJson, RuleLite } from "@/lib/review-shared";

export const dynamic = "force-dynamic";

// GET ?setupId=...  → { rules: [{id,title,weight,seeded,stat:{checked,total}}] }
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const setupId = new URL(req.url).searchParams.get("setupId") ?? "";
  if (!setupId) return NextResponse.json({ error: "setupId wajib" }, { status: 400 });

  const stored = await prisma.setupRule.findMany({ where: { userId: uid, setupId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  let rules: (RuleLite & { seeded?: boolean })[] = stored.map((r) => ({ id: r.id, title: r.title, weight: r.weight }));
  if (rules.length === 0 && setupId !== "*") {
    const s = await prisma.setup.findFirst({ where: { id: setupId, userId: uid }, select: { rules: true } });
    rules = String(s?.rules ?? "").split("\n")
      .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim()).filter(Boolean)
      .map((title, i) => ({ id: `seed-${setupId}-${i}`, title, weight: 3, seeded: true }));
  }

  // seberapa sering tiap aturan dipatuhi, dari snapshot review
  const reviews = await prisma.tradeReview.findMany({ where: { userId: uid }, select: { ruleChecks: true, ruleSnapshot: true } });
  const stat = new Map<string, { checked: number; total: number }>();
  for (const rv of reviews) {
    const snap = parseJson<RuleLite[]>(rv.ruleSnapshot, []);
    const checks = parseJson<Record<string, boolean>>(rv.ruleChecks, {});
    for (const r of snap) {
      const e = stat.get(r.id) ?? { checked: 0, total: 0 };
      e.total += 1; if (checks[r.id]) e.checked += 1;
      stat.set(r.id, e);
    }
  }
  return NextResponse.json({ rules: rules.map((r) => ({ ...r, stat: stat.get(r.id) ?? { checked: 0, total: 0 } })) });
}

// PUT { setupId, rules:[{id?,title,weight}] } → ganti seluruh daftar, urutan = urutan array
export async function PUT(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const b = await req.json();
  const setupId = typeof b.setupId === "string" ? b.setupId : "";
  if (!setupId) return NextResponse.json({ error: "setupId wajib" }, { status: 400 });
  if (setupId !== "*") {
    const own = await prisma.setup.findFirst({ where: { id: setupId, userId: uid }, select: { id: true } });
    if (!own) return NextResponse.json({ error: "Setup tidak ditemukan" }, { status: 404 });
  }
  const incoming: { id?: string; title: string; weight: number }[] = (Array.isArray(b.rules) ? b.rules : [])
    .map((r: any) => ({ id: typeof r.id === "string" && !r.id.startsWith("seed-") && !r.id.startsWith("new-") ? r.id : undefined, title: String(r.title ?? "").trim().slice(0, 160), weight: [1, 2, 3].includes(+r.weight) ? +r.weight : 3 }))
    .filter((r: any) => r.title).slice(0, 30);

  const existing = await prisma.setupRule.findMany({ where: { userId: uid, setupId }, select: { id: true } });
  const keep = new Set(incoming.map((r) => r.id).filter(Boolean) as string[]);
  const toDelete = existing.map((e) => e.id).filter((id) => !keep.has(id));
  await prisma.$transaction([
    ...(toDelete.length ? [prisma.setupRule.deleteMany({ where: { userId: uid, id: { in: toDelete } } })] : []),
    ...incoming.map((r, i) =>
      r.id && existing.some((e) => e.id === r.id)
        ? prisma.setupRule.update({ where: { id: r.id }, data: { title: r.title, weight: r.weight, position: i } })
        : prisma.setupRule.create({ data: { userId: uid, setupId, title: r.title, weight: r.weight, position: i } })),
  ]);
  return NextResponse.json({ ok: true });
}
