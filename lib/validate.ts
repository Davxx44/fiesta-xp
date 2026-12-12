import { AppError } from "./errors";
import { MAX_QUANTITY } from "./game";
import type { ActionType, VoteChoice } from "./types";

const ACTION_TYPES = new Set<ActionType>(["cerveza", "chupito", "cubata", "lio", "mvp"]);

export function parseUsername(input: unknown) {
  if (typeof input !== "string") throw new AppError("Escribe un nombre.");
  const display = input.trim().replace(/\s+/g, " ");
  if (display.length < 3 || display.length > 20) {
    throw new AppError("El nombre tiene que tener entre 3 y 20 caracteres.");
  }
  if (!/^[\p{L}\p{N}](?:[\p{L}\p{N} ]|_(?=[\p{L}\p{N}]))*[\p{L}\p{N}]$/u.test(display)) {
    throw new AppError("Usa letras, números y espacios. Sin símbolos raros.");
  }
  const key = display
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (key.length < 2 || key.includes("..") || key.includes("/")) {
    throw new AppError("Ese nombre no vale.");
  }
  return { display, key };
}

export function parsePassword(input: unknown, label = "La contraseña") {
  if (typeof input !== "string" || input.length < 6 || input.length > 72) {
    throw new AppError(`${label} tiene que tener entre 6 y 72 caracteres.`);
  }
  return input;
}

export function parseAction(input: unknown): ActionType {
  if (typeof input === "string" && ACTION_TYPES.has(input as ActionType)) return input as ActionType;
  throw new AppError("Esa acción no existe.");
}

export function parseQuantity(input: unknown, type: ActionType) {
  if (type === "mvp") return 1;
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : NaN;
  if (!Number.isInteger(value) || value < 1 || value > MAX_QUANTITY) {
    throw new AppError(`La cantidad tiene que estar entre 1 y ${MAX_QUANTITY}.`);
  }
  return value;
}

export function parseChoice(input: unknown): VoteChoice {
  if (input === "favor" || input === "contra") return input;
  throw new AppError("El voto tiene que ser a favor o en contra.");
}

export function parseId(input: unknown, label = "Identificador") {
  if (typeof input !== "string" || !/^[0-9a-f-]{36}$/i.test(input)) {
    throw new AppError(`${label} no válido.`);
  }
  return input;
}
