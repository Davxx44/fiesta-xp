import { NextResponse } from "next/server";
import { setRelationship } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";
import { parseId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const body = (await request.json().catch(() => null)) as { partnerId?: unknown } | null;
  if (!body || typeof body !== "object" || !("partnerId" in body)) {
    throw new AppError("No he entendido la petición.");
  }
  const user = await currentUser();
  const partnerId = body.partnerId === null ? null : parseId(body.partnerId, "Pareja");
  return NextResponse.json(await setRelationship(user.id, partnerId));
});
