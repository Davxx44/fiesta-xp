import { NextResponse } from "next/server";
import { updateAvatar } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { currentUser, withHandler } from "@/lib/http";
import { readImages } from "@/lib/images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const user = await currentUser();
  const images = await readImages(await request.formData(), "photo");
  if (images.length !== 1) throw new AppError("Elige una foto.");
  return NextResponse.json(await updateAvatar(user.id, images[0]));
});
