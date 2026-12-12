import { NextResponse } from "next/server";
import { userDetail } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async (_request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("Esa persona no está.", 404);
  const viewer = await currentUser();
  return NextResponse.json(await userDetail(id, viewer.id));
});
