import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

// The personal rehearsal clip is available only to a local development session.
export async function GET(request: Request) {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
  const host = request.headers.get("host") ?? "";
  if (process.env.NODE_ENV !== "development" || !local.test(host) ||
      !local.test(request.headers.get("x-forwarded-host") ?? host) ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response(null, { status: 404 });
  }
  const cover = new URL(request.url).searchParams.has("cover");
  const bytes = await readFile(join(process.cwd(), ".local", cover ? "sidcup.jpg" : "sidcup.mp4"))
    .catch(() => null);
  if (!bytes) return new Response(null, { status: 404 });
  const headers = new Headers({
    "content-type": cover ? "image/jpeg" : "video/mp4",
    "cache-control": "private, no-store",
    "cross-origin-resource-policy": "same-origin",
    "accept-ranges": "bytes",
  });
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const start = range ? Number(range[1]) : 0;
  const end = Math.min(bytes.length - 1, Number(range?.[2] || bytes.length - 1));
  if (start > end) return new Response(null, {
    status: 416, headers: { "content-range": "bytes */" + bytes.length },
  });
  if (range) headers.set("content-range", `bytes ${start}-${end}/${bytes.length}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(new Uint8Array(bytes.buffer, bytes.byteOffset + start, end - start + 1),
    { status: range ? 206 : 200, headers });
}
