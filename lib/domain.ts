import { randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { AppError, AlreadyExistsError, ConflictError } from "./errors";
import { claimSentence } from "./format";
import {
  actionXp,
  decideMvp,
  MAX_MVP_PHOTOS,
  MVP_WINDOW_MS,
  mvpThreshold,
  rankForXp,
  relationshipBonus,
  relationshipWeeks,
} from "./game";
import { storeImage } from "./images";
import { hitLimit, ipBucket } from "./ratelimit";
import { listJson, readJson, remove, writeJson } from "./store";
import type {
  ActionType,
  AdminClaim,
  AnnulmentRecord,
  ClaimRecord,
  ClaimStatus,
  FeedItem,
  Peer,
  PublicUser,
  UserRecord,
  VoteChoice,
  VoteRecord,
  VoteView,
} from "./types";
import { parsePassword, parseUsername } from "./validate";

const CACHE_MS = 10_000;
const ACTIONS = new Set<ActionType>(["cerveza", "chupito", "cubata", "lio", "mvp"]);
const STATUSES = new Set<ClaimStatus>(["approved", "pending", "rejected"]);

type Snap = {
  at: number;
  now: number;
  users: UserRecord[];
  claims: ClaimRecord[];
  votes: VoteRecord[];
  annulled: Map<string, AnnulmentRecord>;
};

let cache: Snap | null = null;
let dummyHash: string | null = null;

function bust() {
  cache = null;
}

function isUser(value: UserRecord | null | undefined): value is UserRecord {
  return Boolean(
    value &&
      typeof value.id === "string" &&
      typeof value.username === "string" &&
      typeof value.usernameKey === "string" &&
      typeof value.passwordHash === "string",
  );
}

function isClaim(value: ClaimRecord | null | undefined): value is ClaimRecord {
  return Boolean(
    value &&
      typeof value.id === "string" &&
      typeof value.userId === "string" &&
      typeof value.type === "string" &&
      ACTIONS.has(value.type) &&
      typeof value.quantity === "number" &&
      typeof value.status === "string" &&
      STATUSES.has(value.status) &&
      Array.isArray(value.photoUrls),
  );
}

function isVote(value: VoteRecord | null | undefined): value is VoteRecord {
  if (!value || typeof value.claimId !== "string" || typeof value.voterId !== "string") return false;
  return value.choice === "favor" || value.choice === "contra";
}

function directJson(prefix: string, pathname: string) {
  return new RegExp(`^${prefix}[^/]+\\.json$`).test(pathname);
}

async function fallbackHash() {
  dummyHash ??= await hash("fiesta-xp-not-a-user", 10);
  return dummyHash;
}

async function saveUser(user: UserRecord, etag?: string) {
  try {
    return await writeJson(`users/${user.id}.json`, user, { overwrite: true, ifMatch: etag });
  } catch (error) {
    if (error instanceof ConflictError) {
      throw new AppError("Ese cambio ha chocado con otro. Prueba otra vez.", 409);
    }
    throw error;
  }
}

async function reserveUsername(key: string, userId: string, username: string) {
  try {
    await writeJson(`usernames/${key}.json`, { userId, username }, { overwrite: false });
  } catch (error) {
    if (!(error instanceof AlreadyExistsError)) throw error;
    const existing = await readJson<{ userId: string }>(`usernames/${key}.json`);
    if (existing?.data.userId === userId) return;
    throw new AppError("Ese nombre ya está pillado.");
  }
}

async function acquireMvpLock(userId: string, claimId: string) {
  const pathname = `mvp-pending/${userId}.json`;
  const payload = { claimId, userId };
  try {
    await writeJson(pathname, payload, { overwrite: false });
    return;
  } catch (error) {
    if (!(error instanceof AlreadyExistsError)) throw error;
  }
  const lock = await readJson<{ claimId: string }>(pathname);
  if (!lock) {
    await writeJson(pathname, payload, { overwrite: false });
    return;
  }
  const existing = await readJson<ClaimRecord>(`claims/${lock.data.claimId}.json`);
  if (!existing || existing.data.status !== "pending" || existing.data.userId !== userId) {
    await remove(pathname);
    try {
      await writeJson(pathname, payload, { overwrite: false });
      return;
    } catch (error) {
      if (error instanceof AlreadyExistsError) throw new AppError("Ya tienes un MVP pendiente de votación.");
      throw error;
    }
  }
  throw new AppError("Ya tienes un MVP pendiente de votación.");
}

function relevantVotes(claim: ClaimRecord, votes: VoteRecord[], users: UserRecord[]) {
  const ids = new Set(users.map((user) => user.id));
  return votes.filter(
    (vote) => vote.claimId === claim.id && vote.voterId !== claim.userId && ids.has(vote.voterId),
  );
}

function eligibleVoters(claim: ClaimRecord, users: UserRecord[]) {
  return users.some((user) => user.id === claim.userId) ? Math.max(0, users.length - 1) : users.length;
}

async function resolvePending(snap: Snap) {
  for (const claim of snap.claims) {
    if (claim.type !== "mvp" || claim.status !== "pending") continue;
    const votes = relevantVotes(claim, snap.votes, snap.users);
    const eligible = eligibleVoters(claim, snap.users);
    const decision = decideMvp({
      favor: votes.filter((vote) => vote.choice === "favor").length,
      contra: votes.filter((vote) => vote.choice === "contra").length,
      eligible,
      createdAtMs: Date.parse(claim.createdAt),
      nowMs: snap.now,
    });
    if (decision === "pending") continue;
    if (snap.annulled.has(claim.id)) {
      const held = await readJson<{ claimId: string }>(`mvp-pending/${claim.userId}.json`);
      if (held?.data.claimId === claim.id) await remove(`mvp-pending/${claim.userId}.json`);
      continue;
    }
    claim.status = decision;
    claim.resolvedAt = new Date(snap.now).toISOString();
    claim.xpAwarded = decision === "approved" ? actionXp("mvp", claim.quantity) : 0;
    await writeJson(`claims/${claim.id}.json`, claim, { overwrite: true });
    const lock = await readJson<{ claimId: string }>(`mvp-pending/${claim.userId}.json`);
    if (lock?.data.claimId === claim.id) await remove(`mvp-pending/${claim.userId}.json`);
  }
}

async function load(force = false): Promise<Snap> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache;
  const [userRows, claimRows, voteRows, annulRows] = await Promise.all([
    listJson<UserRecord>("users/"),
    listJson<ClaimRecord>("claims/"),
    listJson<VoteRecord>("votes/"),
    listJson<AnnulmentRecord>("annulments/"),
  ]);
  const snap: Snap = {
    at: Date.now(),
    now: Date.now(),
    users: userRows.filter((row) => directJson("users/", row.pathname) && isUser(row.data)).map((row) => row.data),
    claims: claimRows
      .filter((row) => directJson("claims/", row.pathname) && isClaim(row.data))
      .map((row) => row.data),
    votes: voteRows
      .filter((row) => /^votes\/[^/]+\/[^/]+\.json$/.test(row.pathname) && isVote(row.data))
      .map((row) => row.data),
    annulled: new Map(
      annulRows
        .filter((row) => directJson("annulments/", row.pathname) && row.data?.claimId)
        .map((row) => [row.data.claimId, row.data]),
    ),
  };
  if (snap.users.length > 0 && !snap.users.some((user) => user.admin)) {
    const oldest = [...snap.users].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    oldest.admin = true;
    await writeJson(`users/${oldest.id}.json`, oldest, { overwrite: true });
  }
  await resolvePending(snap);
  snap.at = Date.now();
  cache = snap;
  return snap;
}

function counts(claim: ClaimRecord, snap: Snap) {
  return claim.status === "approved" && !snap.annulled.has(claim.id);
}

function visibleClaims(snap: Snap) {
  return sortedClaims(snap).filter((claim) => !snap.annulled.has(claim.id));
}

function buildPublic(user: UserRecord, snap: Snap): PublicUser {
  const xpFromClaims = snap.claims
    .filter((claim) => claim.userId === user.id && counts(claim, snap))
    .reduce((sum, claim) => sum + (Number.isFinite(claim.xpAwarded) ? claim.xpAwarded : 0), 0);
  const startedAt = user.relationship?.startedAt ?? null;
  const weeks = relationshipWeeks(startedAt, snap.now);
  const bonusXp = relationshipBonus(startedAt, snap.now);
  const xp = xpFromClaims + bonusXp;
  const ranked = rankForXp(xp);
  const stats: PublicUser["stats"] = { cerveza: 0, chupito: 0, cubata: 0, lio: 0, mvp: 0 };
  for (const claim of snap.claims) {
    if (claim.userId !== user.id || !counts(claim, snap)) continue;
    stats[claim.type] += claim.quantity;
  }
  const relationship = user.relationship
    ? {
        partnerId: user.relationship.partnerId,
        partnerName: snap.users.find((candidate) => candidate.id === user.relationship?.partnerId)?.username ?? "Pareja",
        startedAt: user.relationship.startedAt,
        weeks,
        bonusXp,
      }
    : null;
  return {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatarUrl,
    admin: user.admin === true,
    xp,
    level: ranked.level,
    rank: ranked.current,
    nextRank: ranked.next ? { id: ranked.next.id, name: ranked.next.name, minXp: ranked.next.minXp } : null,
    progress: ranked.progress,
    xpToNext: ranked.xpToNext,
    relationship,
    stats,
  };
}

function voteView(claim: ClaimRecord, snap: Snap, viewerId: string | null): VoteView | null {
  if (claim.type !== "mvp") return null;
  const votes = relevantVotes(claim, snap.votes, snap.users);
  const eligible = eligibleVoters(claim, snap.users);
  const threshold = mvpThreshold(eligible);
  const myVote = viewerId ? (votes.find((vote) => vote.voterId === viewerId)?.choice ?? null) : null;
  return {
    favor: votes.filter((vote) => vote.choice === "favor").length,
    contra: votes.filter((vote) => vote.choice === "contra").length,
    eligible,
    threshold: Number.isFinite(threshold) ? threshold : null,
    myVote,
    closesAt: new Date(Date.parse(claim.createdAt) + MVP_WINDOW_MS).toISOString(),
    canVote: claim.status === "pending" && Boolean(viewerId) && viewerId !== claim.userId && eligible > 0,
  };
}

function toFeed(claim: ClaimRecord, snap: Snap, viewerId: string | null): FeedItem {
  const author = snap.users.find((user) => user.id === claim.userId);
  const username = author?.username ?? "Alguien";
  return {
    id: claim.id,
    userId: claim.userId,
    username,
    avatarUrl: author?.avatarUrl ?? null,
    type: claim.type,
    quantity: claim.quantity,
    photoUrls: claim.photoUrls,
    status: claim.status,
    xpAwarded: claim.status === "approved" ? claim.xpAwarded : 0,
    createdAt: claim.createdAt,
    sentence: claimSentence(username, claim.type, claim.quantity, claim.status),
    vote: voteView(claim, snap, viewerId),
  };
}

function sortedClaims(snap: Snap) {
  return [...snap.claims].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function peersFor(me: UserRecord, users: UserRecord[]): Peer[] {
  return users
    .filter((user) => user.id !== me.id)
    .map((user) => ({
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      taken: Boolean(user.relationship && user.relationship.partnerId !== me.id),
    }))
    .sort((a, b) => a.username.localeCompare(b.username, "es", { sensitivity: "base" }));
}

async function mustUser(userId: string) {
  const row = await readJson<UserRecord>(`users/${userId}.json`);
  if (!row || !isUser(row.data) || row.data.id !== userId) {
    throw new AppError("Tu sesión ya no vale. Entra otra vez.", 401);
  }
  return row;
}

async function publicOf(userId: string) {
  const snap = await load(true);
  const user = snap.users.find((candidate) => candidate.id === userId);
  if (!user) throw new AppError("Tu sesión ya no vale. Entra otra vez.", 401);
  return { snap, user, profile: buildPublic(user, snap) };
}

function rankDelta(before: PublicUser, after: PublicUser) {
  if (after.level > before.level) return { name: after.rank.name, level: after.level };
  return null;
}

export async function requireUser(userId: string | null) {
  if (!userId) throw new AppError("No has iniciado sesión.", 401);
  const row = await mustUser(userId);
  return row.data;
}

export async function registerUser(input: {
  username: unknown;
  password: unknown;
  image: { bytes: Buffer; type: string } | null;
  ip: string;
}) {
  await hitLimit(`reg-${ipBucket(input.ip)}`, 5, 60 * 60 * 1000);
  const parsed = parseUsername(input.username);
  const password = parsePassword(input.password);
  const passwordHash = await hash(password, 10);
  const id = randomUUID();
  await reserveUsername(parsed.key, id, parsed.display);
  let photo: { url: string; pathname: string } | null = null;
  try {
    if (input.image) photo = await storeImage(id, input.image.bytes, input.image.type);
    let admin = false;
    try {
      await writeJson("bootstrap/admin.json", { userId: id }, { overwrite: false });
      admin = true;
    } catch (error) {
      if (!(error instanceof AlreadyExistsError)) throw error;
    }
    const user: UserRecord = {
      id,
      username: parsed.display,
      usernameKey: parsed.key,
      passwordHash,
      avatarUrl: photo?.url ?? null,
      avatarPath: photo?.pathname ?? null,
      createdAt: new Date().toISOString(),
      admin,
      relationship: null,
    };
    try {
      await writeJson(`users/${id}.json`, user, { overwrite: false });
    } catch (error) {
      if (admin) await remove("bootstrap/admin.json").catch(() => undefined);
      throw error;
    }
    bust();
    return user;
  } catch (error) {
    await remove(`usernames/${parsed.key}.json`).catch(() => undefined);
    if (photo) await remove(photo.pathname).catch(() => undefined);
    if (error instanceof AlreadyExistsError) throw new AppError("No se ha podido crear la cuenta. Prueba otra vez.");
    throw error;
  }
}

export async function authenticate(usernameInput: unknown, passwordInput: unknown, ip: string) {
  await hitLimit(`login-${ipBucket(ip)}`, 10, 15 * 60 * 1000);
  const password = typeof passwordInput === "string" ? passwordInput : "";
  let user: UserRecord | null = null;
  if (typeof usernameInput === "string" && usernameInput.trim()) {
    try {
      const { key } = parseUsername(usernameInput);
      const reservation = await readJson<{ userId: string }>(`usernames/${key}.json`);
      if (reservation?.data.userId) {
        const row = await readJson<UserRecord>(`users/${reservation.data.userId}.json`);
        if (row && isUser(row.data)) user = row.data;
      }
    } catch (error) {
      if (error instanceof AppError) user = null;
      else throw error;
    }
  }
  const ok = await compare(password.length > 0 ? password : " ", user?.passwordHash ?? (await fallbackHash()));
  if (!user || !ok) throw new AppError("Usuario o contraseña incorrectos.", 401);
  return user;
}

export async function homeFor(userId: string) {
  const { profile, snap } = await publicOf(userId);
  const feed = visibleClaims(snap)
    .slice(0, 5)
    .map((claim) => toFeed(claim, snap, userId));
  const openVotes = visibleClaims(snap)
    .filter((claim) => claim.type === "mvp" && claim.status === "pending" && claim.userId !== userId)
    .map((claim) => toFeed(claim, snap, userId))
    .filter((item) => item.vote?.canVote && item.vote.myVote == null);
  return { me: profile, feed, openVotes };
}

export async function rankingFor() {
  const snap = await load();
  const users = snap.users
    .map((user) => buildPublic(user, snap))
    .sort((a, b) => b.xp - a.xp || a.username.localeCompare(b.username, "es", { sensitivity: "base" }))
    .map((user, index) => ({ ...user, place: index + 1 }));
  return { users };
}

export async function userDetail(id: string, viewerId: string) {
  const snap = await load();
  const user = snap.users.find((candidate) => candidate.id === id);
  if (!user) throw new AppError("Esa persona no está.", 404);
  const feed = visibleClaims(snap)
    .filter((claim) => claim.userId === id)
    .map((claim) => toFeed(claim, snap, viewerId));
  return { user: buildPublic(user, snap), feed };
}

export async function feedFor(viewerId: string) {
  const snap = await load();
  return { feed: visibleClaims(snap).map((claim) => toFeed(claim, snap, viewerId)) };
}

export async function accountFor(userId: string) {
  const { profile, snap, user } = await publicOf(userId);
  return { me: profile, peers: peersFor(user, snap.users) };
}

export async function createClaim(input: {
  userId: string;
  type: ActionType;
  quantity: number;
  images: { bytes: Buffer; type: string }[];
}) {
  await hitLimit(`claim-${input.userId}`, 20, 60 * 60 * 1000);
  const row = await mustUser(input.userId);
  if (input.type === "lio" && row.data.relationship) {
    throw new AppError("En relación no se canjean líos.");
  }
  if (input.type === "mvp") {
    if (input.images.length < 1 || input.images.length > MAX_MVP_PHOTOS) {
      throw new AppError(`El MVP necesita entre 1 y ${MAX_MVP_PHOTOS} fotos.`);
    }
  } else if (input.images.length !== 1) {
    throw new AppError("Hace falta una foto de prueba.");
  }

  bust();
  const before = (await publicOf(input.userId)).profile;
  const claimId = randomUUID();
  if (input.type === "mvp") await acquireMvpLock(input.userId, claimId);

  const photos: { url: string; pathname: string }[] = [];
  try {
    for (const image of input.images) {
      photos.push(await storeImage(input.userId, image.bytes, image.type));
    }
    const approved = input.type !== "mvp";
    const now = new Date().toISOString();
    const claim: ClaimRecord = {
      id: claimId,
      userId: input.userId,
      type: input.type,
      quantity: input.quantity,
      photoUrls: photos.map((photo) => photo.url),
      photoPaths: photos.map((photo) => photo.pathname),
      xpAwarded: approved ? actionXp(input.type, input.quantity) : 0,
      status: approved ? "approved" : "pending",
      createdAt: now,
      resolvedAt: approved ? now : null,
    };
    await writeJson(`claims/${claim.id}.json`, claim, { overwrite: false });
    bust();
    const after = await publicOf(input.userId);
    const stored = after.snap.claims.find((item) => item.id === claim.id) ?? claim;
    return {
      claim: toFeed(stored, after.snap, input.userId),
      me: after.profile,
      rankUp: rankDelta(before, after.profile),
    };
  } catch (error) {
    if (input.type === "mvp") {
      const lock = await readJson<{ claimId: string }>(`mvp-pending/${input.userId}.json`);
      if (lock?.data.claimId === claimId) await remove(`mvp-pending/${input.userId}.json`).catch(() => undefined);
    }
    await Promise.all(photos.map((photo) => remove(photo.pathname).catch(() => undefined)));
    throw error;
  }
}

export async function castVote(userId: string, claimId: string, choice: VoteChoice) {
  await hitLimit(`vote-${userId}`, 60, 60 * 60 * 1000);
  await mustUser(userId);
  const claimRow = await readJson<ClaimRecord>(`claims/${claimId}.json`);
  if (!claimRow || !isClaim(claimRow.data) || claimRow.data.type !== "mvp") {
    throw new AppError("Esa votación no existe.", 404);
  }
  if (claimRow.data.userId === userId) throw new AppError("No puedes votar tu propio MVP.");
  if (claimRow.data.status !== "pending") throw new AppError("Esa votación ya está cerrada.");
  const vote: VoteRecord = {
    claimId,
    voterId: userId,
    choice,
    createdAt: new Date().toISOString(),
  };
  await writeJson(`votes/${claimId}/${userId}.json`, vote, { overwrite: true });
  bust();
  const snap = await load(true);
  const claim = snap.claims.find((item) => item.id === claimId);
  if (!claim) throw new AppError("Esa votación no existe.", 404);
  const me = snap.users.find((user) => user.id === userId);
  return {
    claim: toFeed(claim, snap, userId),
    me: me ? buildPublic(me, snap) : null,
  };
}

export async function updateAccount(
  userId: string,
  input: { username?: unknown; currentPassword?: unknown; newPassword?: unknown },
) {
  await hitLimit(`profile-${userId}`, 30, 60 * 60 * 1000);
  const row = await mustUser(userId);
  const user = row.data;
  let etag = row.etag;
  let dirty = false;
  const wantsPassword = typeof input.newPassword === "string" && input.newPassword.length > 0;
  const wantsName = typeof input.username === "string" && input.username.trim().length > 0;
  if (!wantsPassword && !wantsName) throw new AppError("Nada que cambiar.");
  let changed = false;

  if (wantsPassword) {
    const current = typeof input.currentPassword === "string" ? input.currentPassword : "";
    if (!(await compare(current, user.passwordHash))) throw new AppError("La contraseña actual no coincide.");
    user.passwordHash = await hash(parsePassword(input.newPassword, "La nueva contraseña"), 10);
    dirty = true;
    changed = true;
  }

  if (wantsName) {
    const parsed = parseUsername(input.username);
    if (parsed.key !== user.usernameKey) {
      await reserveUsername(parsed.key, user.id, parsed.display);
      const oldKey = user.usernameKey;
      user.username = parsed.display;
      user.usernameKey = parsed.key;
      try {
        const saved = await writeJson(`users/${user.id}.json`, user, { overwrite: true, ifMatch: etag });
        etag = saved.etag;
        dirty = false;
        changed = true;
      } catch (error) {
        await remove(`usernames/${parsed.key}.json`).catch(() => undefined);
        if (error instanceof ConflictError) {
          throw new AppError("Ese cambio ha chocado con otro. Prueba otra vez.", 409);
        }
        throw error;
      }
      await remove(`usernames/${oldKey}.json`).catch(() => undefined);
    } else if (parsed.display !== user.username) {
      user.username = parsed.display;
      await writeJson(`usernames/${parsed.key}.json`, { userId: user.id, username: parsed.display }, { overwrite: true });
      dirty = true;
      changed = true;
    }
  }

  if (!changed) throw new AppError("Nada que cambiar.");
  if (dirty) await saveUser(user, etag);
  bust();
  const fresh = await publicOf(userId);
  return { me: fresh.profile, peers: peersFor(fresh.user, fresh.snap.users) };
}

export async function updateAvatar(userId: string, image: { bytes: Buffer; type: string }) {
  await hitLimit(`profile-${userId}`, 30, 60 * 60 * 1000);
  const row = await mustUser(userId);
  const photo = await storeImage(userId, image.bytes, image.type);
  const previous = row.data.avatarPath;
  row.data.avatarUrl = photo.url;
  row.data.avatarPath = photo.pathname;
  try {
    await saveUser(row.data, row.etag);
  } catch (error) {
    await remove(photo.pathname).catch(() => undefined);
    throw error;
  }
  if (previous) await remove(previous).catch(() => undefined);
  bust();
  const fresh = await publicOf(userId);
  return { me: fresh.profile };
}

export async function setRelationship(userId: string, partnerId: string | null) {
  await hitLimit(`profile-${userId}`, 30, 60 * 60 * 1000);
  bust();
  const before = (await publicOf(userId)).profile;
  const meRow = await mustUser(userId);

  if (partnerId === null) {
    const previousPartner = meRow.data.relationship?.partnerId ?? null;
    meRow.data.relationship = null;
    await saveUser(meRow.data, meRow.etag);
    if (previousPartner) {
      const partner = await readJson<UserRecord>(`users/${previousPartner}.json`);
      if (partner && isUser(partner.data) && partner.data.relationship?.partnerId === userId) {
        partner.data.relationship = null;
        await saveUser(partner.data, partner.etag);
      }
    }
  } else {
    if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new AppError("Esa persona no está.");
    if (partnerId === userId) throw new AppError("No puedes elegirte a ti.");
    const partner = await readJson<UserRecord>(`users/${partnerId}.json`);
    if (!partner || !isUser(partner.data)) throw new AppError("Esa persona no está.");
    const already =
      meRow.data.relationship?.partnerId === partnerId && partner.data.relationship?.partnerId === userId;
    if (!already) {
      if (meRow.data.relationship && meRow.data.relationship.partnerId !== partnerId) {
        throw new AppError("Primero quita la relación actual.");
      }
      if (partner.data.relationship && partner.data.relationship.partnerId !== userId) {
        throw new AppError("Esa persona ya está en relación.");
      }
      const startedAt =
        meRow.data.relationship?.partnerId === partnerId
          ? meRow.data.relationship.startedAt
          : new Date().toISOString();
      const previous = meRow.data.relationship;
      meRow.data.relationship = { partnerId, startedAt };
      partner.data.relationship = { partnerId: userId, startedAt };
      await saveUser(meRow.data, meRow.etag);
      try {
        await saveUser(partner.data, partner.etag);
      } catch (error) {
        const fresh = await mustUser(userId);
        fresh.data.relationship = previous;
        await saveUser(fresh.data, fresh.etag).catch(() => undefined);
        throw error;
      }
    }
  }

  bust();
  const after = await publicOf(userId);
  return {
    me: after.profile,
    peers: peersFor(after.user, after.snap.users),
    rankUp: rankDelta(before, after.profile),
  };
}

async function requireAdmin(userId: string) {
  const row = await mustUser(userId);
  if (row.data.admin !== true) throw new AppError("Solo un admin puede hacer eso.", 403);
  return row;
}

async function mustExisting(userId: string) {
  const row = await readJson<UserRecord>(`users/${userId}.json`);
  if (!row || !isUser(row.data) || row.data.id !== userId) throw new AppError("Esa persona no está.", 404);
  return row;
}

function adminCount(users: UserRecord[]) {
  return users.filter((user) => user.admin === true).length;
}

export async function adminOverview(adminId: string) {
  await requireAdmin(adminId);
  const snap = await load(true);
  const me = snap.users.find((user) => user.id === adminId);
  if (!me) throw new AppError("Tu sesión ya no vale. Entra otra vez.", 401);
  const claims: AdminClaim[] = sortedClaims(snap).map((claim) => {
    const author = snap.users.find((user) => user.id === claim.userId);
    const annulment = snap.annulled.get(claim.id) ?? null;
    const username = author?.username ?? "Alguien";
    return {
      id: claim.id,
      userId: claim.userId,
      username,
      type: claim.type,
      quantity: claim.quantity,
      status: claim.status,
      xpAwarded: counts(claim, snap) ? claim.xpAwarded : 0,
      createdAt: claim.createdAt,
      sentence: claimSentence(username, claim.type, claim.quantity, claim.status),
      photoUrls: claim.photoUrls,
      annulment: annulment ? { reason: annulment.reason, createdAt: annulment.createdAt } : null,
    };
  });
  return {
    users: snap.users
      .map((user) => buildPublic(user, snap))
      .sort((a, b) => a.username.localeCompare(b.username, "es", { sensitivity: "base" })),
    claims,
    me: buildPublic(me, snap),
  };
}

export async function annulClaim(adminId: string, claimId: string, reason: unknown) {
  await requireAdmin(adminId);
  const claim = await readJson<ClaimRecord>(`claims/${claimId}.json`);
  if (!claim || !isClaim(claim.data)) throw new AppError("Ese canjeo no está.", 404);
  const text = typeof reason === "string" ? reason.trim().replace(/\s+/g, " ").slice(0, 200) : "";
  try {
    await writeJson(
      `annulments/${claimId}.json`,
      { claimId, adminId, reason: text, createdAt: new Date().toISOString() } satisfies AnnulmentRecord,
      { overwrite: false },
    );
  } catch (error) {
    if (error instanceof AlreadyExistsError) throw new AppError("Ese canjeo ya está anulado.");
    throw error;
  }
  const lock = await readJson<{ claimId: string }>(`mvp-pending/${claim.data.userId}.json`);
  if (lock?.data.claimId === claimId) await remove(`mvp-pending/${claim.data.userId}.json`);
  bust();
}

export async function closeMvpVote(adminId: string, claimId: string) {
  await requireAdmin(adminId);
  const claim = await readJson<ClaimRecord>(`claims/${claimId}.json`);
  if (!claim || !isClaim(claim.data) || claim.data.type !== "mvp") throw new AppError("Esa votación no está.", 404);
  if (claim.data.status !== "pending") throw new AppError("Esa votación ya está cerrada.");
  claim.data.status = "rejected";
  claim.data.xpAwarded = 0;
  claim.data.resolvedAt = new Date().toISOString();
  await writeJson(`claims/${claimId}.json`, claim.data, { overwrite: true, ifMatch: claim.etag });
  const lock = await readJson<{ claimId: string }>(`mvp-pending/${claim.data.userId}.json`);
  if (lock?.data.claimId === claimId) await remove(`mvp-pending/${claim.data.userId}.json`);
  bust();
}

export async function adminResetPassword(adminId: string, userId: string, password: unknown) {
  await requireAdmin(adminId);
  const row = await mustExisting(userId);
  row.data.passwordHash = await hash(parsePassword(password, "La nueva contraseña"), 10);
  await saveUser(row.data, row.etag);
  bust();
}

export async function setUserAdmin(actorId: string, userId: string, admin: boolean) {
  await requireAdmin(actorId);
  const row = await mustExisting(userId);
  if (row.data.admin === admin) return;
  if (!admin) {
    const snap = await load(true);
    if (adminCount(snap.users) <= 1) throw new AppError("Tiene que quedar al menos un admin.");
  }
  row.data.admin = admin;
  await saveUser(row.data, row.etag);
  bust();
}

export async function removeUser(actorId: string, userId: string) {
  const actor = await requireAdmin(actorId);
  if (actor.data.id === userId) throw new AppError("No puedes borrarte a ti. Pide a otro admin que lo haga.");
  const row = await mustExisting(userId);
  const snap = await load(true);
  if (row.data.admin === true && adminCount(snap.users) <= 1) {
    throw new AppError("No puedes borrar al último admin.");
  }
  const partnerId = row.data.relationship?.partnerId;
  if (partnerId) {
    const partner = await readJson<UserRecord>(`users/${partnerId}.json`);
    if (partner && isUser(partner.data) && partner.data.relationship?.partnerId === userId) {
      partner.data.relationship = null;
      await saveUser(partner.data, partner.etag);
    }
  }
  for (const claim of snap.claims.filter((claim) => claim.userId === userId)) {
    for (const path of claim.photoPaths ?? []) await remove(path).catch(() => undefined);
    await remove(`claims/${claim.id}.json`);
  }
  for (const vote of snap.votes) {
    const claim = snap.claims.find((item) => item.id === vote.claimId);
    if (vote.voterId === userId || claim?.userId === userId) {
      await remove(`votes/${vote.claimId}/${vote.voterId}.json`);
    }
  }
  await remove(`mvp-pending/${userId}.json`);
  if (row.data.avatarPath) await remove(row.data.avatarPath).catch(() => undefined);
  await remove(`usernames/${row.data.usernameKey}.json`);
  await remove(`users/${userId}.json`);
  bust();
}
