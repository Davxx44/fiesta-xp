import type { ActionType, RankInfo, RankTier } from "./types";

export const MVP_WINDOW_MS = 48 * 60 * 60 * 1000;
export const RELATIONSHIP_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const RELATIONSHIP_WEEKLY_XP = 20;
export const MAX_QUANTITY = 10;
export const MAX_MVP_PHOTOS = 4;
export const MAX_IMAGE_BYTES = Math.floor(4.5 * 1024 * 1024);

export const ACTIONS: Record<
  ActionType,
  { xp: number; label: string; noun: [string, string]; hint: string }
> = {
  cerveza: {
    xp: 10,
    label: "Cerveza",
    noun: ["cerveza", "cervezas"],
    hint: "Una caña, un tercio, un botellín.",
  },
  chupito: {
    xp: 15,
    label: "Chupito",
    noun: ["chupito", "chupitos"],
    hint: "Vaso corto. Foto de la ronda.",
  },
  cubata: {
    xp: 25,
    label: "Cubata",
    noun: ["cubata", "cubatas"],
    hint: "Copa larga. La de la pista.",
  },
  lio: {
    xp: 100,
    label: "Lío",
    noun: ["lío", "líos"],
    hint: "Un lío de la noche, con foto de prueba.",
  },
  mvp: {
    xp: 300,
    label: "MVP de la noche",
    noun: ["MVP", "MVP"],
    hint: "Lo vota el grupo. Una propuesta a la vez.",
  },
};

export const RANKS: RankInfo[] = [
  {
    id: "novato",
    name: "Novato de Botellón",
    minXp: 0,
    tier: "stone",
    blurb: "Primera previa. Todo por delante.",
  },
  {
    id: "colega",
    name: "Colega de Previa",
    minXp: 50,
    tier: "stone",
    blurb: "Ya te guardan sitio.",
  },
  {
    id: "catador",
    name: "Catador de Chupitos",
    minXp: 150,
    tier: "stone",
    blurb: "El vaso corto ya te conoce.",
  },
  {
    id: "artista",
    name: "Artista del Cubata",
    minXp: 350,
    tier: "magenta",
    blurb: "La copa, a tu manera.",
  },
  {
    id: "alma",
    name: "Alma de la Pista",
    minXp: 700,
    tier: "magenta",
    blurb: "Cuando suena, sales.",
  },
  {
    id: "iman",
    name: "Imán de la Noche",
    minXp: 1200,
    tier: "magenta",
    blurb: "La gente acaba a tu lado.",
  },
  {
    id: "vip",
    name: "VIP del After",
    minXp: 1900,
    tier: "acid",
    blurb: "La noche sigue cuando otros se van.",
  },
  {
    id: "idolo",
    name: "Ídolo del Garito",
    minXp: 2800,
    tier: "acid",
    blurb: "Te conocen en la puerta.",
  },
  {
    id: "leyenda",
    name: "Leyenda de la Noche",
    minXp: 4200,
    tier: "gold",
    blurb: "De ti se habla el domingo.",
  },
  {
    id: "rey",
    name: "Rey de la Discoteca",
    minXp: 6500,
    tier: "gold",
    blurb: "El último rango. De momento.",
  },
];

export type MvpDecision = "pending" | "approved" | "rejected";

export function rankForXp(xp: number) {
  const safe = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let index = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (safe >= RANKS[i].minXp) index = i;
  }
  const current = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  const span = next ? next.minXp - current.minXp : 1;
  const progress = next ? (safe - current.minXp) / span : 1;
  return {
    current,
    next,
    progress: Math.min(1, Math.max(0, progress)),
    xpToNext: next ? next.minXp - safe : null,
    level: index + 1,
    index,
  };
}

export function relationshipWeeks(startedAtIso: string | null | undefined, nowMs: number) {
  if (!startedAtIso) return 0;
  const start = Date.parse(startedAtIso);
  if (!Number.isFinite(start)) return 0;
  const elapsed = nowMs - start;
  if (elapsed < RELATIONSHIP_WEEK_MS) return 0;
  return Math.floor(elapsed / RELATIONSHIP_WEEK_MS);
}

export function relationshipBonus(startedAtIso: string | null | undefined, nowMs: number) {
  return relationshipWeeks(startedAtIso, nowMs) * RELATIONSHIP_WEEKLY_XP;
}

/** Votes in favor needed to accept. Infinity means nobody can vote yet. */
export function mvpThreshold(eligible: number) {
  if (!Number.isFinite(eligible) || eligible <= 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(eligible * 0.5);
}

export function decideMvp(input: {
  favor: number;
  contra: number;
  eligible: number;
  createdAtMs: number;
  nowMs: number;
}): MvpDecision {
  const threshold = mvpThreshold(input.eligible);
  const expired = input.nowMs - input.createdAtMs >= MVP_WINDOW_MS;
  if (!Number.isFinite(threshold)) return expired ? "rejected" : "pending";
  if (input.favor >= threshold) return "approved";
  const cast = Math.max(0, input.favor) + Math.max(0, input.contra);
  const remaining = Math.max(0, input.eligible - cast);
  if (input.favor + remaining < threshold) return "rejected";
  if (expired) return "rejected";
  return "pending";
}

export function actionXp(type: ActionType, quantity: number) {
  return ACTIONS[type].xp * quantity;
}

export function tierLabel(tier: RankTier) {
  if (tier === "gold") return "oro";
  if (tier === "acid") return "ácido";
  if (tier === "magenta") return "neón";
  return "piedra";
}
