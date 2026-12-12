import { NextResponse } from "next/server";
import {
  adminOverview,
  adminResetPassword,
  annulClaim,
  closeMvpVote,
  removeUser,
  setUserAdmin,
} from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";
import { parseId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const user = await currentUser();
  return NextResponse.json(await adminOverview(user.id));
});

export const POST = withHandler(async (request) => {
  const user = await currentUser();
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    claimId?: unknown;
    userId?: unknown;
    reason?: unknown;
    password?: unknown;
    admin?: unknown;
  } | null;
  if (!body || typeof body !== "object" || typeof body.action !== "string") {
    throw new AppError("No he entendido la petición.");
  }
  if (body.action === "annul") {
    await annulClaim(user.id, parseId(body.claimId, "Canjeo"), body.reason);
  } else if (body.action === "close") {
    await closeMvpVote(user.id, parseId(body.claimId, "Votación"));
  } else if (body.action === "password") {
    await adminResetPassword(user.id, parseId(body.userId, "Persona"), body.password);
  } else if (body.action === "role") {
    if (typeof body.admin !== "boolean") throw new AppError("No he entendido el permiso.");
    await setUserAdmin(user.id, parseId(body.userId, "Persona"), body.admin);
  } else if (body.action === "delete") {
    await removeUser(user.id, parseId(body.userId, "Persona"));
  } else {
    throw new AppError("No he entendido la petición.");
  }
  return NextResponse.json(await adminOverview(user.id));
});
