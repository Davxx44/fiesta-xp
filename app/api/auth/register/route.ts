import { NextResponse } from "next/server";
import { registerUser } from "@/lib/domain";
import { AppError } from "@/lib/errors";
import { withHandler } from "@/lib/http";
import { readImages } from "@/lib/images";
import { clientIp } from "@/lib/ratelimit";
import { setSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withHandler(async (request) => {
  const form = await request.formData();
  const images = await readImages(form, "photo");
  if (images.length > 1) throw new AppError("Solo una foto de perfil.");
  const user = await registerUser({
    username: form.get("username"),
    password: form.get("password"),
    image: images[0] ?? null,
    ip: clientIp(request),
  });
  await setSession(user.id);
  return NextResponse.json({ ok: true });
});
