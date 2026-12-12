import { NextResponse } from "next/server";
import { castVote } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";
import { parseChoice, parseId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const body = (await request.json().catch(() => null)) as { claimId?: unknown; choice?: unknown } | null;
  if (!body || typeof body !== "object") throw new AppError("No he entendido la petición.");
  const user = await currentUser();
  return NextResponse.json(await castVote(user.id, parseId(body.claimId, "Votación"), parseChoice(body.choice)));
});
