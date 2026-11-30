/** Alamat gambar untuk browser. Store Blob Private tidak bisa dibuka langsung, jadi lewat proxy /api/shots/file. */
export const isPrivateBlobUrl = (url: string) => url.includes(".private.blob.");
export const shotUrl = (s: { id: string; url: string }) => (isPrivateBlobUrl(s.url) ? `/api/shots/file?id=${encodeURIComponent(s.id)}` : s.url);
export const withShotUrl = <T extends { id: string; url: string }>(s: T): T => ({ ...s, url: shotUrl(s) });
