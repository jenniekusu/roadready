import { networkInterfaces } from "node:os";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const requestUrl = new URL(request.url);
  if (forwardedHost && !forwardedHost.startsWith("localhost")) {
    const protocol = forwardedProto || requestUrl.protocol.replace(":", "");
    return NextResponse.json({ origin: `${protocol}://${forwardedHost}` });
  }

  const port = requestUrl.port || (requestUrl.protocol === "https:" ? "443" : "80");
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((item) => item?.family === "IPv4" && !item.internal)
    .map((item) => item!.address);
  const host = addresses[0] ?? requestUrl.hostname;
  const portSuffix = (requestUrl.protocol === "https:" && port === "443") || (requestUrl.protocol === "http:" && port === "80") ? "" : `:${port}`;
  return NextResponse.json({ origin: `${requestUrl.protocol}//${host}${portSuffix}` });
}
