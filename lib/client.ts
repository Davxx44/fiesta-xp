export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(url, { ...init, headers });
  const data = (await response.json().catch(() => ({}))) as { error?: unknown };
  if (response.status === 401 && !url.startsWith("/api/auth/")) {
    window.location.href = "/login";
  }
  if (!response.ok) {
    throw new ApiError(typeof data.error === "string" ? data.error : "Algo ha fallado", response.status);
  }
  return data as T;
}

export function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login") || value.startsWith("/register")) {
    return "/";
  }
  return value;
}

export function celebrateRank(name: string) {
  window.dispatchEvent(new CustomEvent("fiesta-rank", { detail: name }));
}

export function storeRank(userId: string, level: number) {
  localStorage.setItem(`fiesta-rank:${userId}`, String(level));
}

export function rememberRank(userId: string, level: number, name: string) {
  const key = `fiesta-rank:${userId}`;
  const raw = localStorage.getItem(key);
  storeRank(userId, level);
  const previous = raw == null ? NaN : Number(raw);
  if (Number.isFinite(previous) && previous > 0 && level > previous) celebrateRank(name);
}

export async function compressImage(file: File) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("No hemos podido leer esa foto. Prueba con JPG.");
  }
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No hemos podido preparar la foto.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let quality = 0.82;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    blob = await new Promise((resolve) => canvas.toBlob((result) => resolve(result), "image/jpeg", quality));
    if (blob && blob.size <= 4_200_000) break;
    quality *= 0.72;
  }
  if (!blob) throw new Error("No hemos podido preparar la foto.");
  if (blob.size > 4_200_000) throw new Error("Esa foto sigue pesando demasiado.");
  return new File([blob], "prueba.jpg", { type: "image/jpeg" });
}
