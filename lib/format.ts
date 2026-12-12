import { ACTIONS } from "./game";
import type { ActionType, ClaimStatus } from "./types";

export function claimSentence(
  username: string,
  type: ActionType,
  quantity: number,
  status: ClaimStatus,
) {
  if (type === "mvp") {
    if (status === "pending") return `${username} quiere el MVP de la noche`;
    if (status === "rejected") return `El MVP de ${username} no ha salido`;
    return `${username} se ha llevado el MVP de la noche`;
  }
  const noun = quantity === 1 ? ACTIONS[type].noun[0] : ACTIONS[type].noun[1];
  return `${username} ha canjeado x${quantity} ${noun}`;
}

export function formatXp(xp: number) {
  return `${new Intl.NumberFormat("es-ES").format(Math.max(0, Math.floor(xp)))} XP`;
}

export function formatWhen(iso: string, nowMs = Date.now()) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const diff = Math.round((then - nowMs) / 1000);
  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.min(diff, -1), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 604800) return rtf.format(Math.round(diff / 86400), "day");
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(then);
}

export function formatRemaining(closesAt: string, nowMs = Date.now()) {
  const ms = Date.parse(closesAt) - nowMs;
  if (!Number.isFinite(ms) || ms <= 0) return "se cierra ya";
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return `cierra en ${hours} h`;
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `cierra en ${minutes} min`;
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  const day = now.getDay();
  const weekendNight = (day === 5 || day === 6 || day === 0) && (hour >= 20 || hour < 6);
  if (weekendNight) return "Esta noche se sale";
  if (hour < 6 || hour >= 21) return "Buenas noches";
  if (hour < 13) return "Buenos días";
  return "Buenas tardes";
}
