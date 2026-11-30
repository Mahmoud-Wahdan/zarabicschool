import { encode } from "next-auth/jwt";
import type { JWTEncodeParams } from "next-auth/jwt";

export const NORMAL_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;
export const REMEMBERED_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const REMEMBERABLE_ROLES = new Set(["TEACHER", "STUDENT", "GUARDIAN"]);

export function getSessionMaxAge(
  role: string | undefined,
  rememberMe: boolean,
  mustChangePassword: boolean,
): number {
  if (
    rememberMe &&
    !mustChangePassword &&
    role &&
    REMEMBERABLE_ROLES.has(role)
  ) {
    return REMEMBERED_SESSION_MAX_AGE_SECONDS;
  }

  return NORMAL_SESSION_MAX_AGE_SECONDS;
}

export function encodeSessionJwt(params: JWTEncodeParams): Promise<string> {
  const token = params.token ?? {};
  const role = typeof token.role === "string" ? token.role : undefined;
  const maxAge = getSessionMaxAge(
    role,
    token.rememberMe === true,
    token.mustChangePassword === true,
  );

  return encode({ ...params, maxAge });
}
