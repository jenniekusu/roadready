import { readRoad, ReadingError } from "@/lib/astra-road";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const error = (reason: string, status = 503) => response({ error: reason }, status);
const requests: number[] = [];
let pending = false;

export async function POST(request: Request) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (process.env.NODE_ENV !== "development" || !local.test(host) ||
      (request.headers.get("x-forwarded-host") ?? host) !== host ||
      (origin !== "http://" + host && origin !== "https://" + host) ||
      request.headers.get("sec-fetch-site") !== "same-origin") return error("forbidden", 403);
  if (request.headers.get("content-type") !== "application/json" ||
      !(Number(request.headers.get("content-length")) <= 160)) return error("invalid", 400);
  const payload = await request.json().catch(() => null);
  if (!payload || Object.keys(payload).length !== 2) return error("invalid", 400);
  const { phase, at } = payload;
  if (!["approach", "crossing"].includes(phase) || !Number.isFinite(at) || at < 1.9 || at > 23.95)
    return error("invalid", 400);
  const now = Date.now();
  while (requests.length && now - requests[0] > 60000) requests.shift();
  if (pending || requests.length >= 6) return error("rate", 429);
  pending = true;
  requests.push(now);
  try {
    const crossing = phase === "crossing";
    const result = await readRoad(at - 1.9, at, crossing ? 6 : 3, request.signal);
    return response(result);
  } catch (e) {
    if (e instanceof ReadingError) return error(e.message);
    if (e instanceof Error && e.name === "TimeoutError") return error("timeout", 504);
    if (e instanceof Error && "code" in e && e.code === "ENOENT") return error("clip");
    return error("offline");
  } finally {
    pending = false;
  }
}
