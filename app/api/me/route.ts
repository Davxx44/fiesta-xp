import { NextResponse } from "next/server";
import { accountFor, updateAccount } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const user = await currentUser();
  return NextResponse.json(await accountFor(user.id));
});

export const PATCH = withHandler(async (request) => {
  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    currentPassword?: unknown;
    newPassword?: unknown;
  } | null;
  if (!body || typeof body !== "object") throw new AppError("No he entendido la petición.");
  const user = await currentUser();
  return NextResponse.json(
    await updateAccount(user.id, {
      username: body.username,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    }),
  );
});
