/** Perkecil gambar di browser (maks sisi 1600px) dan simpan sebagai WebP supaya hemat kuota penyimpanan. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/webp", quality));
    if (!blob || blob.size >= file.size) return file.size > 3 * 1024 * 1024 && blob ? new File([blob], "shot.webp", { type: "image/webp" }) : file;
    return new File([blob], (file.name.replace(/\.[^.]+$/, "") || "shot") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}
