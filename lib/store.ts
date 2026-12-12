import { createHash } from "node:crypto";
import { del, get, list, put } from "@vercel/blob";
import { AlreadyExistsError, ConflictError, StorageConfigError } from "./errors";

/**
 * One record per blob. Nothing here read-modify-writes a shared file.
 *
 * users/<id>.json                  account (private)
 * usernames/<key>.json             unique name lock (private, no overwrite)
 * claims/<id>.json                 one canjeo (private)
 * votes/<claimId>/<voterId>.json   one vote (private, overwrite to change it)
 * mvp-pending/<userId>.json        single open MVP lock (private, no overwrite)
 * ratelimit/<bucket>.json          sliding window (private, overwrite)
 * images/<userId>/<uuid>.<ext>     avatar or proof (public, immutable path)
 *
 * XP and the ranking are computed by listing users and claims.
 * `next dev` without BLOB_READ_WRITE_TOKEN keeps the same paths in memory
 * so the UI can be tried locally. Production never falls back: it throws.
 */

type Access = "public" | "private";

type MemBlob = {
  body: Buffer;
  contentType: string;
  access: Access;
  etag: string;
};

type Saved = { etag: string; url: string; pathname: string };

const memoryHost = globalThis as unknown as { __fiestaMem?: Map<string, MemBlob> };

function memoryMap() {
  memoryHost.__fiestaMem ??= new Map();
  return memoryHost.__fiestaMem;
}

export function resetMemoryStore() {
  memoryHost.__fiestaMem = new Map();
}

export function usesMemoryStore() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return false;
  return process.env.NODE_ENV !== "production";
}

function assertConfigured() {
  if (!usesMemoryStore() && !process.env.BLOB_READ_WRITE_TOKEN) throw new StorageConfigError();
}

function isConflict(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message).toLowerCase() : "";
  return name === "BlobPreconditionFailedError" || message.includes("precondition") || message.includes("etag");
}

function memoryPut(
  pathname: string,
  body: Buffer,
  opts: { access: Access; contentType: string; overwrite: boolean; ifMatch?: string },
): Saved {
  const map = memoryMap();
  const existing = map.get(pathname);
  if (opts.ifMatch) {
    if (!existing || existing.etag !== opts.ifMatch) throw new ConflictError();
  } else if (existing && !opts.overwrite) {
    throw new AlreadyExistsError();
  }
  const etag = createHash("sha1").update(body).update(String(Date.now())).update(pathname).digest("hex");
  map.set(pathname, { body, contentType: opts.contentType, access: opts.access, etag });
  return { etag, url: `memory://${pathname}`, pathname };
}

async function putBlob(
  pathname: string,
  body: Buffer,
  opts: { access: Access; contentType: string; overwrite: boolean; ifMatch?: string },
): Promise<Saved> {
  assertConfigured();
  if (usesMemoryStore()) return memoryPut(pathname, body, opts);
  try {
    const result = await put(pathname, body, {
      access: opts.access,
      addRandomSuffix: false,
      allowOverwrite: opts.ifMatch ? true : opts.overwrite,
      contentType: opts.contentType,
      cacheControlMaxAge: 60,
      ...(opts.ifMatch ? { ifMatch: opts.ifMatch } : {}),
    });
    return { etag: result.etag, url: result.url, pathname: result.pathname };
  } catch (error) {
    if (isConflict(error)) throw new ConflictError();
    if (!opts.overwrite && !opts.ifMatch) {
      const existing = await get(pathname, { access: opts.access, useCache: false }).catch(() => null);
      if (existing && existing.statusCode === 200) throw new AlreadyExistsError();
    }
    throw error;
  }
}

export async function readJson<T>(pathname: string): Promise<{ data: T; etag: string } | null> {
  assertConfigured();
  if (usesMemoryStore()) {
    const blob = memoryMap().get(pathname);
    if (!blob) return null;
    try {
      return { data: JSON.parse(blob.body.toString("utf8")) as T, etag: blob.etag };
    } catch (error) {
      console.error("Blob JSON ilegible", pathname, error);
      return null;
    }
  }
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  try {
    const text = await new Response(result.stream).text();
    return { data: JSON.parse(text) as T, etag: result.blob.etag };
  } catch (error) {
    console.error("Blob JSON ilegible", pathname, error);
    return null;
  }
}

export async function writeJson(
  pathname: string,
  data: unknown,
  opts: { overwrite: boolean; ifMatch?: string },
) {
  const body = Buffer.from(JSON.stringify(data));
  return putBlob(pathname, body, {
    access: "private",
    contentType: "application/json",
    overwrite: opts.overwrite,
    ifMatch: opts.ifMatch,
  });
}

export async function writeBytes(pathname: string, bytes: Buffer, contentType: string) {
  const saved = await putBlob(pathname, bytes, {
    access: "public",
    contentType,
    overwrite: false,
  });
  if (usesMemoryStore()) {
    return { ...saved, url: `data:${contentType};base64,${bytes.toString("base64")}` };
  }
  return saved;
}

export async function remove(pathname: string) {
  assertConfigured();
  if (!pathname || pathname.includes("..")) return;
  if (usesMemoryStore()) {
    memoryMap().delete(pathname);
    return;
  }
  try {
    await del(pathname);
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (name === "BlobNotFoundError" || message.includes("not found") || message.includes("404")) return;
    throw error;
  }
}

export async function listPathnames(prefix: string) {
  assertConfigured();
  if (usesMemoryStore()) {
    return [...memoryMap().keys()].filter((key) => key.startsWith(prefix)).sort();
  }
  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) pathnames.push(blob.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return pathnames;
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      out[current] = await fn(items[current]);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return out;
}

export async function listJson<T>(prefix: string) {
  const pathnames = (await listPathnames(prefix)).filter((pathname) => pathname.endsWith(".json"));
  const rows = await mapPool(pathnames, 8, async (pathname) => {
    const row = await readJson<T>(pathname);
    return row ? { pathname, data: row.data, etag: row.etag } : null;
  });
  return rows.filter((row): row is { pathname: string; data: T; etag: string } => row !== null);
}
