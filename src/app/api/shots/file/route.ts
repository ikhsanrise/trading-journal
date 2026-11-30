import { NextRequest, NextResponse } from "next/server";
import * as blobSdk from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/review-server";

export const dynamic = "force-dynamic";

// GET ?id=... → mengalirkan gambar dari Blob store Private, hanya untuk pemiliknya
export async function GET(req: NextRequest) {
  const uid = await requireUserId();
  if (typeof uid !== "string") return uid;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const shot = await prisma.tradeShot.findFirst({ where: { id, userId: uid } });
  if (!shot) return new NextResponse("Not found", { status: 404 });
  try {
    const result = await (blobSdk as any).get(shot.url, { access: "private" });
    if (!result || result.statusCode !== 200) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(result.stream, {
      headers: { "Content-Type": result.blob.contentType, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" },
    });
  } catch (e) {
    console.error("shots file", e);
    return new NextResponse("Gagal memuat gambar", { status: 500 });
  }
}
