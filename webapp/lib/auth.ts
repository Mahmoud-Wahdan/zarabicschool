
import { randomUUID } from "node:crypto";
import "server-only";

import bcrypt from "bcrypt";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { toInternationalDigits } from "./messaging/phone";
import { prisma } from "./prisma";
import {
  getLoginBlockStatus,
  logLoginBlock,
  recordLoginFailure,
  recordLoginSuccess,
} from "./auth/login-throttle";
import { getClientIp } from "./request";
import { logEvent } from "./observability/logger";
import { recordSecurityEvent } from "./security/events";
import {
  loginSchema,
  normalizeUsername,
} from "./validation/auth";
import {
  encodeSessionJwt,
  getSessionMaxAge,
  REMEMBERED_SESSION_MAX_AGE_SECONDS,
} from "./auth/session-policy";

export type SessionRole =
  | "ADMIN"
  | "SUPERVISOR"
  | "TEACHER"
  | "STUDENT"
  | "GUARDIAN";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      sessionVersion: number;
      name?: string | null;
      email?: string | null;
      role: SessionRole;
      username: string;
      mustChangePassword: boolean;
      rememberMe?: boolean;
    };
  }

  interface User {
    sessionVersion: number;
    role: SessionRole;
    username: string;
    mustChangePassword: boolean;
    rememberMe?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sessionVersion?: number;
    role?: SessionRole;
    username?: string;
    mustChangePassword?: boolean;
    rememberMe?: boolean;
    authSessionExpiresAt?: number;
    /** Batch 5 B5-17: one id per sign-in, kept across token refreshes; step-up proofs are bound to it. */
    sessionId?: string;
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,

  session: {
    strategy: "jwt",
    maxAge: REMEMBERED_SESSION_MAX_AGE_SECONDS,
  },
  jwt: {
    encode: encodeSessionJwt,
  },

  pages: {
    signIn: "/login",
  },

  providers: [
    CredentialsProvider({
      name: "Username and password",

      credentials: {
        username: {
          label: "Username",
          type: "text",
        },
        rememberMe: {
          label: "Remember me",
          type: "text",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials, req) {
        const requestId = randomUUID();
        const parsed = loginSchema.safeParse(credentials ?? {});

        if (!parsed.success) {
          logEvent({
            level: "WARN",
            event: "auth.login.validation_failed",
            requestId,
            errorCategory: "authentication",
            authFailureCategory: "unauthenticated",
          });
          return null;
        }

        const { username, password } = parsed.data;
        const rememberMe = credentials?.rememberMe === "true";
        const ip = getClientIp(req.headers);

        const loginBlock = getLoginBlockStatus(username, ip);
        if (loginBlock) {
          logLoginBlock("[AUTH] LOGIN_BLOCKED", requestId);
          return null;
        }

        const identifier = normalizeUsername(username);
        const digits = toInternationalDigits(username);

        const phones = digits
          ? [username, `+${digits}`, digits, `00${digits}`]
          : [];

        if (digits?.startsWith("20")) {
          phones.push(`0${digits.slice(2)}`);
        }

        const matches = await prisma.user.findMany({
          where: {
            OR: [
              { username: identifier },
              {
                email: {
                  equals: identifier,
                  mode: "insensitive",
                },
              },
              ...(phones.length
                ? [{ phone: { in: phones } }]
                : []),
            ],
          },

          take: 2,

          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
            passwordHash: true,
            role: true,
            isActive: true,
            mustChangePassword: true,
            sessionVersion: true,
            academyId: true,
          },
        });

        const user = matches.length === 1 ? matches[0] : null;

        if (user) {
          const userBlock = getLoginBlockStatus(user.username, ip);
          if (userBlock) {
            logLoginBlock("[AUTH] USER_BLOCKED", requestId);
            return null;
          }
        }

        if (!user || !user.isActive) {
          logEvent({
            level: "WARN",
            event: "auth.login.user_unavailable",
            requestId,
            errorCategory: "authentication",
            authFailureCategory: "unauthenticated",
          });

          recordLoginFailure(username, ip);
          return null;
        }

        const passwordValid = await bcrypt.compare(
          password,
          user.passwordHash,
        );

        if (!passwordValid) {
          logEvent({
            level: "WARN",
            event: "auth.login.password_mismatch",
            requestId,
            errorCategory: "authentication",
            authFailureCategory: "unauthenticated",
          });

          recordLoginFailure(user.username, ip);
          // Batch 5 B5-18: a wrong password for an existing account (no secret is recorded).
          await recordSecurityEvent({ academyId: user.academyId, userId: user.id, actorId: user.id, action: "LOGIN_FAILED" });
          return null;
        }

        recordLoginSuccess(user.username, ip);
        await recordSecurityEvent({ academyId: user.academyId, userId: user.id, actorId: user.id, action: "LOGIN_SUCCEEDED" });

        logEvent({
          level: "INFO",
          event: "auth.login.succeeded",
          requestId,
        });

        return {
          id: user.id,
          name: user.displayName,
          email: user.email,
          role: user.role,
          username: user.username,
          mustChangePassword: user.mustChangePassword,
          sessionVersion: user.sessionVersion,
          rememberMe,
        };
      },
    }),
  ],

  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.username = user.username;
        token.mustChangePassword = user.mustChangePassword;
        token.sessionVersion = user.sessionVersion;
        token.rememberMe = user.rememberMe === true;
        token.sessionId = randomUUID();
      }

      const maxAge = getSessionMaxAge(
        typeof token.role === "string" ? token.role : undefined,
        token.rememberMe === true,
        token.mustChangePassword === true,
      );
      token.authSessionExpiresAt = Date.now() + maxAge * 1000;

      return token;
    },

    session({ session, token }) {
      session.user.id = token.sub ?? "";
      session.user.role = token.role ?? "STUDENT";
      session.user.username = token.username ?? "";
      session.user.mustChangePassword =
        token.mustChangePassword ?? false;
      session.user.sessionVersion = token.sessionVersion ?? 0;
      session.expires = new Date(
        token.authSessionExpiresAt ??
          Date.now() +
            getSessionMaxAge(
              token.role,
              token.rememberMe === true,
              token.mustChangePassword === true,
            ) *
              1000,
      ).toISOString();

      return session;
    },
  },
};
