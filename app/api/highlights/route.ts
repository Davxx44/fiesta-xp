import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { readJpegClock } from "@/lib/exif";
import { currentUser, withHandler } from "@/lib/http";
import {
  createHighlight,
  deleteHighlight,
  listHighlights,
  moveHighlight,
  storeHighlightFile,
} from "@/lib/highlights";
import { mp4DurationSeconds } from "@/lib/mp4";
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS } from "@/lib/media-limits";
import { isNightKey, madridLocalToMs } from "@/lib/nights";
import { sniffImage } from "@/lib/images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sniffVideo(bytes: Buffer): "video/mp4" | "video/webm" | "video/quicktime" | null {
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  if (bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp") {
    const brand = bytes.toString("ascii", 8, 12);
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }
  return null;
}

export const GET = withHandler(async (request) => {
  const user = await currentUser();
  const night = new URL(request.url).searchParams.get("night");
  if (night && !isNightKey(night)) throw new AppError("Esa noche no vale.");
  return NextResponse.json(await listHighlights(user.id, night ?? undefined));
});

export const POST = withHandler(async (request) => {
  const user = await currentUser();
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as {
      action?: string;
      id?: string;
      nightKey?: string;
      kind?: string;
      url?: string;
      pathname?: string;
      posterUrl?: string | null;
      posterPath?: string | null;
      capturedAt?: string;
    };
    if (body.action === "delete") {
      if (!body.id) throw new AppError("Ese highlight no está.", 404);
      await deleteHighlight(user.id, body.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "move") {
      if (!body.id || !body.nightKey) throw new AppError("Esa noche no vale.");
      await moveHighlight(user.id, body.id, body.nightKey);
      return NextResponse.json({ ok: true });
    }
    if (body.kind !== "video" || !body.url || !body.pathname || !body.capturedAt) {
      throw new AppError("No he entendido la subida.");
    }
    const capturedAtMs = Date.parse(body.capturedAt);
    await createHighlight({
      userId: user.id,
      kind: "video",
      url: body.url,
      pathname: body.pathname,
      posterUrl: body.posterUrl ?? null,
      posterPath: body.posterPath ?? null,
      capturedAtMs,
      nightKey: body.nightKey,
    });
    return NextResponse.json({ ok: true });
  }

  const form = await request.formData();
  const action = String(form.get("action") ?? "create");
  if (action === "poster") {
    const poster = form.get("file");
    if (!(poster instanceof File) || poster.size <= 0 || poster.size > 2 * 1024 * 1024) {
      throw new AppError("La miniatura no vale.");
    }
    const posterBytes = Buffer.from(await poster.arrayBuffer());
    if (!sniffImage(posterBytes)) throw new AppError("La miniatura tiene que ser una imagen.");
    const saved = await storeHighlightFile(user.id, posterBytes, "image/jpeg");
    return NextResponse.json({ url: saved.url, pathname: saved.pathname });
  }
  if (action === "delete") {
    await deleteHighlight(user.id, String(form.get("id") ?? ""));
    return NextResponse.json({ ok: true });
  }
  const nightKey = String(form.get("nightKey") ?? "");
  const capturedAtMs = Number(form.get("capturedAt"));
  const file = form.get("file");
  const poster = form.get("poster");
  if (!(file instanceof File) || file.size <= 0) throw new AppError("Elige una foto o un vídeo.");
  if (file.size > VIDEO_MAX_BYTES) throw new AppError("Ese vídeo pasa de 50 MB. Prueba a recortarlo.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const imageType = sniffImage(bytes);
  const videoType = imageType ? null : sniffVideo(bytes);
  if (!imageType && !videoType) throw new AppError("Solo valen fotos JPG, PNG o WebP, y vídeos MP4, MOV o WebM.");
  if (videoType === "video/mp4" || videoType === "video/quicktime") {
    const duration = mp4DurationSeconds(bytes);
    if (duration != null && duration > VIDEO_MAX_SECONDS + 0.5) {
      throw new AppError("Ese vídeo dura más de 60 s. Elige un clip más corto.");
    }
  }
  let captured = Number.isFinite(capturedAtMs) ? capturedAtMs : Date.now();
  if (imageType) {
    const clock = readJpegClock(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    if (clock && !form.get("capturedAt")) {
      captured = madridLocalToMs(clock.year, clock.month, clock.day, clock.hour, clock.minute, clock.second);
    }
  }
  const stored = await storeHighlightFile(user.id, bytes, imageType ?? videoType!);
  let posterUrl: string | null = null;
  let posterPath: string | null = null;
  if (poster instanceof File && poster.size > 0 && poster.size < 2 * 1024 * 1024) {
    const posterBytes = Buffer.from(await poster.arrayBuffer());
    if (sniffImage(posterBytes)) {
      const saved = await storeHighlightFile(user.id, posterBytes, "image/jpeg");
      posterUrl = saved.url;
      posterPath = saved.pathname;
    }
  }
  await createHighlight({
    userId: user.id,
    kind: imageType ? "image" : "video",
    url: stored.url,
    pathname: stored.pathname,
    posterUrl,
    posterPath,
    capturedAtMs: captured,
    nightKey: nightKey || null,
  });
  return NextResponse.json({ ok: true });
});
