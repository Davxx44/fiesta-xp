import { NextResponse } from "next/server";
import { authenticate } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { withHandler } from "@/lib/http";
import { clientIp } from "@/lib/ratelimit";
import { setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const body = (await request.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  if (!body || typeof body !== "object") throw new AppError("No he entendido la petición.");
  const user = await authenticate(body.username, body.password, clientIp(request));
  await setSession(user.id);
  return NextResponse.json({ ok: true });
});
