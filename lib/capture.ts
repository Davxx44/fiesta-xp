import { readJpegClock } from "./exif";
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS } from "./media-limits";
import { compressImage } from "./client";
import { madridLocalToMs, nightChoices, nightKeyFromMs } from "./nights";

export async function momentOf(file: File) {
  if (file.type.startsWith("image/") || file.type === "") {
    try {
      const clock = readJpegClock(await file.slice(0, 512 * 1024).arrayBuffer());
      if (clock) return madridLocalToMs(clock.year, clock.month, clock.day, clock.hour, clock.minute, clock.second);
    } catch {
      /* the camera clock is optional */
    }
  }
  if (file.lastModified > 0) return file.lastModified;
  return Date.now();
}

export async function prepareVideo(file: File) {
  if (file.size > VIDEO_MAX_BYTES) throw new Error("Ese vídeo pasa de 50 MB. Prueba a recortarlo.");
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.playsInline = true;
    video.muted = true;
    const duration = await new Promise<number>((resolve, reject) => {
      video.onloadedmetadata = () => resolve(video.duration);
      video.onerror = () => reject(new Error("No hemos podido leer ese vídeo."));
      video.src = url;
    });
    if (!Number.isFinite(duration)) throw new Error("No hemos podido leer ese vídeo.");
    if (duration > VIDEO_MAX_SECONDS + 0.4) throw new Error("Ese vídeo dura más de 60 s. Elige un clip más corto.");
    let poster: File | null = null;
    try {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        if (video.readyState >= 2) done();
        else video.onloadeddata = done;
      });
      const target = Math.min(0.2, Math.max(0, duration / 2));
      if (target > 0) {
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
          video.currentTime = target;
        });
      }
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, 1));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((result) => resolve(result), "image/jpeg", 0.72));
      if (blob) poster = new File([blob], "poster.jpg", { type: "image/jpeg" });
    } catch {
      poster = null;
    }
    return { duration, poster };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareImage(file: File) {
  const capturedAt = await momentOf(file);
  const image = await compressImage(file);
  return { capturedAt, image };
}

export function choicesFor(ms: number) {
  return nightChoices(nightKeyFromMs(ms));
}
