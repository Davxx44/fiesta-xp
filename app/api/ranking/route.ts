import { NextResponse } from "next/server";
import { rankingFor } from "@/lib/domain";
import { currentUser, withHandler } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withHandler(async () => {
  await currentUser();
  return NextResponse.json(await rankingFor());
});
