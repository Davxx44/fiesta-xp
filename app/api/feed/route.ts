import { NextResponse } from "next/server";
import { feedFor } from "@/lib/domain";
import { currentUser, withHandler } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  const user = await currentUser();
  return NextResponse.json(await feedFor(user.id));
});
