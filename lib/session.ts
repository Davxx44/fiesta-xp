import { cookies } from "next/headers";
import { COOKIE_NAME, readUserId, SESSION_MAX_AGE, signUser } from "./jwt";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function setSession(userId: string) {
  const token = await signUser(userId);
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, cookieOptions(SESSION_MAX_AGE));
}

export async function clearSession() {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", cookieOptions(0));
}

export async function sessionUserId() {
  const jar = await cookies();
  return readUserId(jar.get(COOKIE_NAME)?.value);
}
