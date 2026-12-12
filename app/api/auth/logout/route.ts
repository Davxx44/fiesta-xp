import { NextResponse } from "next/server";
import { withHandler } from "@/lib/http";
import { clearSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async () => {
  await clearSession();
  return NextResponse.json({ ok: true });
});
