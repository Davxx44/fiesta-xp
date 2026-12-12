import { randomUUID } from "node:crypto";
import { AppError, AlreadyExistsError } from "./errors";
import { hitLimit } from "./ratelimit";
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS } from "./media-limits";
import { isNightKey, nightKeyFromMs, nightLabel } from "./nights";
import { listJson, readJson, remove, usesMemoryStore, writeBytes, writeJson } from "./store";
import type { HighlightView, NightSummary, UserRecord } from "./types";

export { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS };

export type HighlightRecord = {
  id: string;
  userId: string;
  kind: "image" | "video";
  url: string;
  pathname: string;
  posterUrl: string | null;
  posterPath: string | null;
  capturedAt: string;
  nightKey: string;
  createdAt: string;
};

function isHighlight(value: HighlightRecord | null | undefined): value is HighlightRecord {
  return Boolean(value && typeof value.id === "string" && typeof value.userId === "string" && typeof value.url === "string" && isNightKey(value.nightKey));
}

async function loadAll() {
  const [users, rows] = await Promise.all([
    listJson<UserRecord>("users/"),
    listJson<HighlightRecord>("highlights/"),
  ]);
  return {
    users: users.map((row) => row.data).filter((user) => user && typeof user.id === "string"),
    items: rows
      .filter((row) => /^highlights\/[^/]+\.json$/.test(row.pathname) && isHighlight(row.data))
      .map((row) => row.data),
  };
}

function viewOf(item: HighlightRecord, users: UserRecord[], viewerId: string): HighlightView {
  const author = users.find((user) => user.id === item.userId);
  const viewer = users.find((user) => user.id === viewerId);
  return {
    id: item.id,
    userId: item.userId,
    username: author?.username ?? "Alguien",
    avatarUrl: author?.avatarUrl ?? null,
    kind: item.kind,
    url: item.url,
    posterUrl: item.posterUrl,
    capturedAt: item.capturedAt,
    nightKey: item.nightKey,
    nightLabel: nightLabel(item.nightKey),
    canDelete: item.userId === viewerId || viewer?.admin === true,
  };
}

export async function listHighlights(viewerId: string, night?: string) {
  const { users, items } = await loadAll();
  const visible = night ? items.filter((item) => item.nightKey === night) : items;
  const views = visible
    .map((item) => viewOf(item, users, viewerId))
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt) || a.id.localeCompare(b.id));
  const byNight = new Map<string, HighlightView[]>();
  for (const item of items.map((entry) => viewOf(entry, users, viewerId))) {
    const group = byNight.get(item.nightKey) ?? [];
    group.push(item);
    byNight.set(item.nightKey, group);
  }
  const nights: NightSummary[] = [...byNight.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([nightKey, group]) => ({
      nightKey,
      label: nightLabel(nightKey),
      count: group.length,
      covers: group
        .slice()
        .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
        .map((item) => item.posterUrl || (item.kind === "image" ? item.url : ""))
        .filter(Boolean)
        .slice(0, 4),
    }));
  return { clientUpload: !usesMemoryStore(), nights, items: night ? views : [] };
}

function safeMediaUrl(url: string, pathname: string, userId: string) {
  if (!pathname.startsWith(`highlights-media/${userId}/`) || pathname.includes("..")) return false;
  if (usesMemoryStore()) return url.startsWith("data:");
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith(".blob.vercel-storage.com")) return false;
    return decodeURIComponent(parsed.pathname).includes(`/highlights-media/${userId}/`);
  } catch {
    return false;
  }
}

export async function createHighlight(input: {
  userId: string;
  kind: "image" | "video";
  url: string;
  pathname: string;
  posterUrl?: string | null;
  posterPath?: string | null;
  capturedAtMs: number;
  nightKey?: string | null;
}) {
  await hitLimit(`media-${input.userId}`, 40, 60 * 60 * 1000);
  if (!Number.isFinite(input.capturedAtMs)) throw new AppError("No hemos podido leer la hora de esa toma.");
  const nightKey = input.nightKey && isNightKey(input.nightKey) ? input.nightKey : nightKeyFromMs(input.capturedAtMs);
  if (!isNightKey(nightKey)) throw new AppError("Esa noche no vale.");
  if (!safeMediaUrl(input.url, input.pathname, input.userId)) throw new AppError("Ese archivo no se puede guardar.");
  if (input.posterUrl && input.posterPath && !safeMediaUrl(input.posterUrl, input.posterPath, input.userId)) {
    throw new AppError("La miniatura no se puede guardar.");
  }
  const id = randomUUID();
  const record: HighlightRecord = {
    id,
    userId: input.userId,
    kind: input.kind,
    url: input.url,
    pathname: input.pathname,
    posterUrl: input.posterUrl ?? null,
    posterPath: input.posterPath ?? null,
    capturedAt: new Date(input.capturedAtMs).toISOString(),
    nightKey,
    createdAt: new Date().toISOString(),
  };
  try {
    await writeJson(`highlights/${id}.json`, record, { overwrite: false });
  } catch (error) {
    if (error instanceof AlreadyExistsError) throw new AppError("Ese highlight ya está.");
    throw error;
  }
  return record;
}

export async function storeHighlightFile(userId: string, bytes: Buffer, contentType: string) {
  const ext = contentType === "video/webm" ? "webm" : contentType === "video/quicktime" ? "mov" : contentType === "video/mp4" ? "mp4" : "jpg";
  const pathname = `highlights-media/${userId}/${randomUUID()}.${ext}`;
  const saved = await writeBytes(pathname, bytes, contentType);
  return { url: saved.url, pathname: saved.pathname };
}

async function mustHighlight(id: string) {
  const row = await readJson<HighlightRecord>(`highlights/${id}.json`);
  if (!row || !isHighlight(row.data) || row.data.id !== id) throw new AppError("Ese highlight no está.", 404);
  return row;
}

async function canEdit(viewerId: string, item: HighlightRecord) {
  if (item.userId === viewerId) return;
  const user = await readJson<UserRecord>(`users/${viewerId}.json`);
  if (user?.data.admin === true) return;
  throw new AppError("Solo quien lo subió, o un admin, puede quitarlo.", 403);
}

export async function deleteHighlight(viewerId: string, id: string) {
  const row = await mustHighlight(id);
  await canEdit(viewerId, row.data);
  await remove(row.data.pathname).catch(() => undefined);
  if (row.data.posterPath) await remove(row.data.posterPath).catch(() => undefined);
  await remove(`highlights/${id}.json`);
}

export async function moveHighlight(viewerId: string, id: string, nightKey: string) {
  if (!isNightKey(nightKey)) throw new AppError("Esa noche no vale.");
  const row = await mustHighlight(id);
  await canEdit(viewerId, row.data);
  row.data.nightKey = nightKey;
  await writeJson(`highlights/${id}.json`, row.data, { overwrite: true, ifMatch: row.etag });
}
