import { NextResponse } from "next/server";
import { readController, writeController } from "@/lib/controller-store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ session: string }> }) {
  const { session } = await context.params;
  const state = readController(session);
  return NextResponse.json({
    ...state,
    connected: Date.now() - state.updatedAt < 3500,
  });
}

export async function POST(request: Request, context: { params: Promise<{ session: string }> }) {
  const { session } = await context.params;
  const body = await request.json();
  return NextResponse.json(writeController(session, body));
}
