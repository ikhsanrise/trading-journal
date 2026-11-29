import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function uid() {
  const s = await getServerSession(authOptions);
  return (s?.user as any)?.id as string | undefined;
}

// GET ?date=yyyy-MM-dd  → { note }     |  GET ?month=yyyy-MM → { dates: [..] } (tanggal yang punya catatan)
export async function GET(req: NextRequest) {
  const userId = await uid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const date = sp.get("date");
  if (date && DATE_RE.test(date)) {
    const n = await prisma.dayNote.findUnique({ where: { userId_date: { userId, date } } });
    return NextResponse.json({ note: n?.note ?? "" });
  }
  const month = sp.get("month");
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const rows = await prisma.dayNote.findMany({ where: { userId, date: { startsWith: month } }, select: { date: true } });
    return NextResponse.json({ dates: rows.map((r) => r.date) });
  }
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}

// PUT { date, note } → simpan; note kosong = hapus
export async function PUT(req: NextRequest) {
  const userId = await uid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await req.json();
  if (typeof b.date !== "string" || !DATE_RE.test(b.date)) return NextResponse.json({ error: "Tanggal tidak valid" }, { status: 400 });
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 4000) : "";
  if (!note) {
    await prisma.dayNote.deleteMany({ where: { userId, date: b.date } });
    return NextResponse.json({ ok: true, note: "" });
  }
  await prisma.dayNote.upsert({
    where: { userId_date: { userId, date: b.date } },
    create: { userId, date: b.date, note },
    update: { note },
  });
  return NextResponse.json({ ok: true, note });
}
