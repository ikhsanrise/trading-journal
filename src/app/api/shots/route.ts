import { NextRequest, NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";

export const dynamic = "force-dynamic";
const MAX_BYTES = 3 * 1024 * 1024; // gambar sudah dikompres di browser, jauh di bawah ini
const MAX_PER_TRADE = 12;

// POST multipart: file, tradeId, kind (before|after|other), caption?
export async function POST(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Penyimpanan gambar belum dikonfigurasi (BLOB_READ_WRITE_TOKEN)." }, { status: 503 });
  }
  const form = await req.formData();
  const file = form.get("file");
  const tradeId = String(form.get("tradeId") ?? "");
  const kind = ["before", "after"].includes(String(form.get("kind"))) ? String(form.get("kind")) : "other";
  if (!(file instanceof File) || !file.type.startsWith("image/")) return NextResponse.json({ error: "File harus berupa gambar" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Gambar terlalu besar (maks 3 MB)" }, { status: 413 });

  const trade = await prisma.trade.findFirst({ where: { id: tradeId, account: { userId: uid } }, select: { id: true } });
  if (!trade) return NextResponse.json({ error: "Trade tidak ditemukan" }, { status: 404 });
  const count = await prisma.tradeShot.count({ where: { tradeId, userId: uid } });
  if (count >= MAX_PER_TRADE) return NextResponse.json({ error: `Maksimal ${MAX_PER_TRADE} gambar per trade` }, { status: 400 });

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const blob = await put(`shots/${uid}/${tradeId}.${ext}`, file, { access: "public", addRandomSuffix: true, contentType: file.type });
  const shot = await prisma.tradeShot.create({ data: { userId: uid, tradeId, kind, url: blob.url } });
  return NextResponse.json(shot);
}

// DELETE ?id=...
export async function DELETE(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const shot = await prisma.tradeShot.findFirst({ where: { id, userId: uid } });
  if (!shot) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  try { await del(shot.url); } catch { /* file sudah hilang, lanjut hapus baris */ }
  await prisma.tradeShot.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
