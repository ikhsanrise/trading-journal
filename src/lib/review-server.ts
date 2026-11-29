import { prisma } from "@/lib/prisma";
import { RuleLite } from "@/lib/review-shared";

export { requireUserId } from "@/lib/ea-server";

/** Aturan efektif untuk satu setup: aturan setup (atau teks lama di Setup.rules bila belum ada) + aturan umum. */
export async function rulesFor(userId: string, setupId: string | null): Promise<RuleLite[]> {
  const stored = await prisma.setupRule.findMany({
    where: { userId, setupId: { in: [setupId ?? "__none__", "*"] } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  let own = stored.filter((r) => r.setupId !== "*").map((r) => ({ id: r.id, title: r.title, weight: r.weight }));
  const general = stored.filter((r) => r.setupId === "*").map((r) => ({ id: r.id, title: r.title, weight: r.weight }));
  if (own.length === 0 && setupId) {
    const s = await prisma.setup.findFirst({ where: { id: setupId, userId }, select: { rules: true } });
    own = String(s?.rules ?? "").split("\n")
      .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim()).filter(Boolean)
      .map((title, i) => ({ id: `seed-${setupId}-${i}`, title, weight: 3 }));
  }
  return [...own, ...general];
}
