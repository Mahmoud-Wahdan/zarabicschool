
import "server-only";

import bcrypt from "bcrypt";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { toInternationalDigits } from "./messaging/phone";
import { prisma } from "./prisma";
import {
  loginBlocked,
  recordLoginFailure,
  recordLoginSuccess,
} from "./auth/login-throttle";
import { getClientIp } from "./request";
import {
  loginSchema,
  normalizeUsername,
} from "./validation/auth";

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
    };
  }

  interface User {
    sessionVersion: number;
    role: SessionRole;
    username: string;
    mustChangePassword: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sessionVersion?: number;
    role?: SessionRole;
    username?: string;
    mustChangePassword?: boolean;
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,

  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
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
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials, req) {
        const parsed = loginSchema.safeParse(credentials ?? {});

        if (!parsed.success) {
          console.warn("[AUTH] VALIDATION_FAILED");
          return null;
        }

        const { username, password } = parsed.data;
        const ip = getClientIp(req.headers);

        if (loginBlocked(username, ip)) {
          console.warn("[AUTH] LOGIN_BLOCKED");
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
          },
        });

        const user = matches.length === 1 ? matches[0] : null;

        if (user && loginBlocked(user.username, ip)) {
          console.warn("[AUTH] USER_BLOCKED");
          return null;
        }

        if (!user || !user.isActive) {
          console.warn("[AUTH] USER_CHECK_FAILED", {
            matchCount: matches.length,
            active: user?.isActive ?? null,
          });

          recordLoginFailure(username, ip);
          return null;
        }

        const passwordValid = await bcrypt.compare(
          password,
          user.passwordHash,
        );

        if (!passwordValid) {
          console.warn("[AUTH] PASSWORD_MISMATCH");

          recordLoginFailure(user.username, ip);
          return null;
        }

        recordLoginSuccess(user.username, ip);

        console.info("[AUTH] LOGIN_SUCCESS", {
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        });

        return {
          id: user.id,
          name: user.displayName,
          email: user.email,
          role: user.role,
          username: user.username,
          mustChangePassword: user.mustChangePassword,
          sessionVersion: user.sessionVersion,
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
      }

      return token;
    },

    session({ session, token }) {
      session.user.id = token.sub ?? "";
      session.user.role = token.role ?? "STUDENT";
      session.user.username = token.username ?? "";
      session.user.mustChangePassword =
        token.mustChangePassword ?? false;
      session.user.sessionVersion = token.sessionVersion ?? 0;

      return session;
    },
  },
};
