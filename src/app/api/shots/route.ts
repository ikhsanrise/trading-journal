import { NextRequest, NextResponse } from "next/server";
import * as blobSdk from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";
import { withShotUrl } from "@/lib/shot-url";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const MAX_BYTES = 4 * 1024 * 1024; // batas body fungsi Vercel ±4,5 MB; gambar sudah dikompres di browser
const MAX_PER_TRADE = 12;

/** Simpan ke Blob. Store Public dan Private sama-sama didukung: coba Public dulu, jika store-nya Private ulangi sebagai Private. */
async function putAny(pathname: string, file: File) {
  const opts = { addRandomSuffix: true, contentType: file.type } as const;
  try {
    return await blobSdk.put(pathname, file, { ...opts, access: "public" });
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    if (/private/i.test(msg) || /access/i.test(msg)) return await (blobSdk as any).put(pathname, file, { ...opts, access: "private" });
    throw e;
  }
}

// POST multipart: file, tradeId, kind (before|after|other)
export async function POST(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
      return NextResponse.json({ error: "Penyimpanan gambar belum tersambung. Hubungkan Blob store ke project lalu redeploy." }, { status: 503 });
    }
    const form = await req.formData();
    const file = form.get("file");
    const tradeId = String(form.get("tradeId") ?? "");
    const kind = ["before", "after"].includes(String(form.get("kind"))) ? String(form.get("kind")) : "other";
    if (!file || typeof file === "string" || !String((file as File).type).startsWith("image/")) return NextResponse.json({ error: "File harus berupa gambar" }, { status: 400 });
    const img = file as File;
    if (img.size > MAX_BYTES) return NextResponse.json({ error: "Gambar terlalu besar (maks 4 MB)" }, { status: 413 });

    const trade = await prisma.trade.findFirst({ where: { id: tradeId, account: { userId: uid } }, select: { id: true } });
    if (!trade) return NextResponse.json({ error: "Trade tidak ditemukan" }, { status: 404 });
    const count = await prisma.tradeShot.count({ where: { tradeId, userId: uid } });
    if (count >= MAX_PER_TRADE) return NextResponse.json({ error: `Maksimal ${MAX_PER_TRADE} gambar per trade` }, { status: 400 });

    const ext = img.type === "image/png" ? "png" : img.type === "image/webp" ? "webp" : img.type === "image/gif" ? "gif" : "jpg";
    const blob = await putAny(`shots/${uid}/${tradeId}.${ext}`, img);
    const shot = await prisma.tradeShot.create({ data: { userId: uid, tradeId, kind, url: blob.url } });
    return NextResponse.json(withShotUrl(shot));
  } catch (e: any) {
    console.error("shots POST", e);
    return NextResponse.json({ error: `Upload gagal: ${String(e?.message ?? e).slice(0, 200)}` }, { status: 500 });
  }
}

// DELETE ?id=...
export async function DELETE(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const shot = await prisma.tradeShot.findFirst({ where: { id, userId: uid } });
  if (!shot) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  try { await blobSdk.del(shot.url); } catch { /* file sudah hilang, lanjut hapus baris */ }
  await prisma.tradeShot.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
