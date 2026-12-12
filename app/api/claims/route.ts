import { NextResponse } from "next/server";
import { createClaim } from "@/lib/domain";
import { currentUser, withHandler } from "@/lib/http";
import { readImages } from "@/lib/images";
import { parseAction, parseQuantity } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const user = await currentUser();
  const form = await request.formData();
  const type = parseAction(form.get("type"));
  const quantity = parseQuantity(String(form.get("quantity") ?? "1"), type);
  const images = await readImages(form, "photo");
  return NextResponse.json(await createClaim({ userId: user.id, type, quantity, images }));
});
