import { createHmac, createHash, randomUUID } from "node:crypto";
import { del, get, head, list, put } from "@vercel/blob";
import { AlreadyExistsError, ConflictError, SecretMissingError, StorageConfigError } from "./errors";

/**
 * One logical record, one current blob. A public Blob store cannot hold
 * private blobs, and its CDN will not serve a fresh overwrite (cache=0 is
 * rejected, and query strings are not part of the cache key).
 *
 * JSON therefore lives under an unguessable prefix derived from SESSION_SECRET.
 * Records that change are written to a new pathname and the previous one is
 * deleted; list() (the Blob API, not the CDN) decides which one is current.
 * Locks that must fail the second writer (username, MVP pendiente, anulación,
 * primer admin) stay a single pathname with allowOverwrite: false. Existence
 * of those locks is checked with head(), which also skips the CDN.
 *
 * Photos and highlight media stay at images/ and highlights-media/.
 * Those URLs are the only blob URLs returned to the client.
 *
 * d/<hmac>/users/<id>/<stamp>.json
 * d/<hmac>/claims/<id>/<stamp>.json
 * d/<hmac>/votes/<claimId>/<voterId>/<stamp>.json
 * d/<hmac>/ratelimit/<bucket>/<stamp>.json
 * d/<hmac>/usernames/<key>.json
 * d/<hmac>/mvp-pending/<userId>.json
 * d/<hmac>/annulments/<claimId>.json
 * d/<hmac>/bootstrap/admin.json
 * d/<hmac>/highlights/<id>/<stamp>.json
 */

type MemBlob = {
  body: Buffer;
  contentType: string;
  etag: string;
  uploadedAt: number;
};

type Listed = { pathname: string; etag: string; uploadedAt: number };
type Saved = { etag: string; pathname: string };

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

export function dataPrefix() {
  if (usesMemoryStore()) return "d/memory";
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new SecretMissingError();
  const mac = createHmac("sha256", secret).update("fiesta-xp-blob-v1").digest("hex");
  return `d/${mac}`;
}

function assertLogical(pathname: string) {
  if (!pathname || pathname.includes("..") || pathname.startsWith("/") || pathname.includes("\\")) {
    throw new Error("Ruta de blob no válida");
  }
}

function physical(logical: string) {
  assertLogical(logical);
  if (logical.startsWith("images/") || logical.startsWith("highlights-media/")) return logical;
  return `${dataPrefix()}/${logical}`;
}

function isLock(logical: string) {
  return (
    logical.startsWith("usernames/") ||
    logical.startsWith("mvp-pending/") ||
    logical.startsWith("annulments/") ||
    logical.startsWith("bootstrap/")
  );
}

function folderFor(logical: string) {
  if (!logical.endsWith(".json")) throw new Error("Ruta de blob no válida");
  return `${physical(logical.slice(0, -".json".length))}/`;
}

function isNotFound(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message).toLowerCase() : "";
  return name === "BlobNotFoundError" || message.includes("not found") || message.includes("does not exist") || message.includes("404");
}

function isConflict(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message).toLowerCase() : "";
  return name === "BlobPreconditionFailedError" || message.includes("precondition") || message.includes("etag");
}

function newer(a: Listed, b: Listed) {
  return a.uploadedAt - b.uploadedAt || (a.pathname < b.pathname ? -1 : a.pathname > b.pathname ? 1 : 0);
}

async function listPhysical(prefix: string): Promise<Listed[]> {
  assertConfigured();
  if (usesMemoryStore()) {
    return [...memoryMap().entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([pathname, blob]) => ({ pathname, etag: blob.etag, uploadedAt: blob.uploadedAt }))
      .sort(newer);
  }
  const found: Listed[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) {
      found.push({ pathname: blob.pathname, etag: blob.etag, uploadedAt: blob.uploadedAt.getTime() });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  found.sort(newer);
  return found;
}

async function putPublic(pathname: string, body: Buffer, contentType: string, overwrite: boolean) {
  assertConfigured();
  if (usesMemoryStore()) {
    const map = memoryMap();
    if (map.has(pathname) && !overwrite) throw new AlreadyExistsError();
    const etag = createHash("sha1").update(body).update(String(Date.now())).update(pathname).digest("hex");
    map.set(pathname, { body, contentType, etag, uploadedAt: Date.now() });
    return { etag, pathname };
  }
  try {
    const result = await put(pathname, body, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: overwrite,
      contentType,
      cacheControlMaxAge: 60,
    });
    return { etag: result.etag, pathname: result.pathname };
  } catch (error) {
    if (!overwrite) {
      try {
        await head(pathname);
        throw new AlreadyExistsError();
      } catch (headError) {
        if (headError instanceof AlreadyExistsError) throw headError;
        if (!isNotFound(headError) && !isConflict(error)) throw error;
      }
    }
    if (isConflict(error)) throw new ConflictError();
    throw error;
  }
}

async function readBody<T>(pathname: string): Promise<{ data: T; etag: string } | null> {
  if (usesMemoryStore()) {
    const blob = memoryMap().get(pathname);
    if (!blob) return null;
    try {
      return { data: JSON.parse(blob.body.toString("utf8")) as T, etag: blob.etag };
    } catch (error) {
      console.error("JSON ilegible", error);
      return null;
    }
  }
  const result = await get(pathname, { access: "public" });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  try {
    const text = await new Response(result.stream).text();
    return { data: JSON.parse(text) as T, etag: result.blob.etag };
  } catch (error) {
    console.error("JSON ilegible", error);
    return null;
  }
}

async function deletePhysical(pathname: string) {
  if (!pathname || pathname.includes("..")) return;
  if (usesMemoryStore()) {
    memoryMap().delete(pathname);
    return;
  }
  try {
    await del(pathname);
  } catch (error) {
    if (isNotFound(error)) return;
    throw error;
  }
}

export async function readJson<T>(logical: string): Promise<{ data: T; etag: string } | null> {
  assertConfigured();
  if (logical.startsWith("images/") || logical.startsWith("highlights-media/")) return null;
  if (isLock(logical)) {
    const pathname = physical(logical);
    if (usesMemoryStore()) return readBody<T>(pathname);
    try {
      await head(pathname);
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    const body = await readBody<T>(pathname);
    if (!body) throw new Error("No se ha podido leer el registro recién escrito");
    return body;
  }
  const generations = await listPhysical(folderFor(logical));
  for (let index = generations.length - 1; index >= 0; index -= 1) {
    const body = await readBody<T>(generations[index].pathname);
    if (body) return body;
  }
  return null;
}

export async function writeJson(
  logical: string,
  data: unknown,
  opts: { overwrite: boolean; ifMatch?: string },
): Promise<Saved> {
  const body = Buffer.from(JSON.stringify(data));
  if (isLock(logical)) {
    return putPublic(physical(logical), body, "application/json", opts.overwrite);
  }
  const folder = folderFor(logical);
  const before = await listPhysical(folder);
  const latest = before.at(-1);
  if (!opts.overwrite && latest) throw new AlreadyExistsError();
  if (opts.ifMatch && (!latest || latest.etag !== opts.ifMatch)) throw new ConflictError();
  const stamp = `${String(Date.now()).padStart(16, "0")}-${randomUUID()}`;
  const pathname = `${folder}${stamp}.json`;
  const saved = await putPublic(pathname, body, "application/json", false);
  const after = await listPhysical(folder);
  const winner = after.at(-1);
  if (winner && winner.pathname !== pathname && after.some((blob) => blob.pathname === pathname)) {
    await deletePhysical(pathname);
    throw new ConflictError();
  }
  if (winner?.pathname === pathname) {
    await Promise.all(after.filter((blob) => blob.pathname !== pathname).map((blob) => deletePhysical(blob.pathname)));
  }
  return { etag: saved.etag, pathname: logical };
}

export async function writeBytes(pathname: string, bytes: Buffer, contentType: string) {
  assertLogical(pathname);
  if (!pathname.startsWith("images/") && !pathname.startsWith("highlights-media/")) {
    throw new Error("Los archivos van en images/ o highlights-media/");
  }
  await putPublic(pathname, bytes, contentType, false);
  if (usesMemoryStore()) {
    return { url: `data:${contentType};base64,${bytes.toString("base64")}`, pathname };
  }
  const meta = await head(pathname);
  return { url: meta.url, pathname: meta.pathname };
}

export async function remove(logical: string) {
  assertConfigured();
  if (!logical || logical.includes("..")) return;
  if (logical.startsWith("images/") || logical.startsWith("highlights-media/")) {
    await deletePhysical(logical);
    return;
  }
  if (isLock(logical)) {
    await deletePhysical(physical(logical));
    return;
  }
  const generations = await listPhysical(folderFor(logical));
  await Promise.all(generations.map((blob) => deletePhysical(blob.pathname)));
}

function logicalFromListed(pathname: string, prefix: string): string | null {
  const root = `${dataPrefix()}/`;
  if (!pathname.startsWith(root)) return null;
  const rest = pathname.slice(root.length);
  if (!rest.startsWith(prefix)) return null;
  if (isLock(rest)) return rest;
  const generation = rest.match(/^(users|claims|ratelimit|highlights)\/([^/]+)\/[^/]+\.json$/);
  if (generation) return `${generation[1]}/${generation[2]}.json`;
  const vote = rest.match(/^votes\/([^/]+)\/([^/]+)\/[^/]+\.json$/);
  if (vote) return `votes/${vote[1]}/${vote[2]}.json`;
  return null;
}

export async function listJson<T>(prefix: string) {
  const grouped = new Map<string, Listed>();
  for (const blob of await listPhysical(`${dataPrefix()}/${prefix}`)) {
    const logical = logicalFromListed(blob.pathname, prefix);
    if (!logical) continue;
    const current = grouped.get(logical);
    if (!current || newer(current, blob) < 0) grouped.set(logical, blob);
  }
  const entries = [...grouped.entries()];
  const rows = await mapPool(entries, 8, async ([logical, blob]) => {
    const row = await readBody<T>(blob.pathname);
    return row ? { pathname: logical, data: row.data, etag: row.etag } : null;
  });
  return rows.filter((row): row is { pathname: string; data: T; etag: string } => row !== null);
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
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}
