import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";

export async function POST(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const b = await req.json();
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 40) : "";
  if (!name) return NextResponse.json({ error: "Nama tag wajib diisi" }, { status: 400 });
  await prisma.mistakeTag.upsert({ where: { userId_name: { userId: uid, name } }, create: { userId: uid, name }, update: {} });
  return NextResponse.json({ ok: true, name });
}
