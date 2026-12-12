import { randomUUID } from "node:crypto";
import { AppError } from "./errors";
import { MAX_IMAGE_BYTES } from "./game";
import { writeBytes } from "./store";

export function sniffImage(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export async function readImages(form: FormData, field: string) {
  const files = form
    .getAll(field)
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  const images: { bytes: Buffer; type: "image/jpeg" | "image/png" | "image/webp" }[] = [];
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES) throw new AppError("Esa foto pesa demasiado (máx. 4,5 MB).");
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw new AppError("La prueba tiene que ser una imagen JPG, PNG o WebP.");
    images.push({ bytes, type });
  }
  return images;
}

export async function storeImage(userId: string, bytes: Buffer, contentType: string) {
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const pathname = `images/${userId}/${randomUUID()}.${ext}`;
  const saved = await writeBytes(pathname, bytes, contentType);
  return { url: saved.url, pathname: saved.pathname };
}
