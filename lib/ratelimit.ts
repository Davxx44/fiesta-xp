import { createHash } from "node:crypto";
import { AppError } from "./errors";
import { readJson, writeJson } from "./store";

export function ipBucket(ip: string) {
  return createHash("sha256").update(ip).digest("hex").slice(0, 24);
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "local";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/** Best-effort sliding window. A concurrent pair can slip one extra hit; that's the point of "light". */
export async function hitLimit(bucket: string, limit: number, windowMs: number) {
  if (!/^[a-z0-9-]{4,80}$/i.test(bucket)) throw new AppError("Límite no válido.");
  const pathname = `ratelimit/${bucket}.json`;
  const now = Date.now();
  const current = await readJson<{ timestamps: number[] }>(pathname);
  const fresh = (current?.data.timestamps ?? []).filter((stamp) => now - stamp < windowMs);
  if (fresh.length >= limit) {
    const oldest = fresh[0] ?? now;
    const wait = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    throw new AppError(`Demasiados intentos. Prueba en ${wait} s.`, 429);
  }
  fresh.push(now);
  await writeJson(pathname, { timestamps: fresh.slice(-limit) }, { overwrite: true });
}
