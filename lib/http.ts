import { NextResponse } from "next/server";
import { AppError, SecretMissingError, StorageConfigError } from "./errors";
import { sessionUserId } from "./session";
import { requireUser } from "./domain";

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function currentUser() {
  const userId = await sessionUserId();
  return requireUser(userId);
}

export function handleError(error: unknown) {
  if (error instanceof AppError) return jsonError(error.message, error.status);
  if (error instanceof SecretMissingError) {
    return jsonError("Falta SESSION_SECRET en el servidor (mínimo 32 caracteres).", 503);
  }
  if (error instanceof StorageConfigError) {
    return jsonError("Falta BLOB_READ_WRITE_TOKEN en el servidor.", 503);
  }
  console.error(error);
  return jsonError("Algo ha fallado. Prueba otra vez.", 500);
}

export function withHandler<C>(fn: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    try {
      return await fn(request, context);
    } catch (error) {
      return handleError(error);
    }
  };
}
