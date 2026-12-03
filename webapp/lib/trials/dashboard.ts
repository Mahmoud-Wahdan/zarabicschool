import type { Prisma } from "../../generated/prisma/client";
import { ensureAutomaticTrialEntitlement, getTrialEligibility } from "./eligibility";

const trialDashboardSelect = {
  id: true,
  studentId: true,
  status: true,
  bookingRequests: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { id: true, preferredStartAt: true, timezone: true, status: true },
  },
  trialSessions: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
      id: true,
      status: true,
      completedAt: true,
      sessionStudent: {
        select: {
          session: {
            select: {
              id: true,
              status: true,
              scheduledStart: true,
              scheduledEnd: true,
              durationMinutes: true,
              timezone: true,
              teacher: { select: { user: { select: { displayName: true } } } },
              subject: { select: { nameAr: true, nameEn: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.TrialEntitlementSelect;

type TrialDashboardEntitlement = Prisma.TrialEntitlementGetPayload<{
  select: typeof trialDashboardSelect;
}>;

export type TrialDashboardEntry = {
  studentId: string;
  eligible: boolean;
  eligibilityReason: "ELIGIBLE" | "PAID_HISTORY" | "TRIAL_HISTORY";
  entitlement: null | {
    id: string;
    status: string;
    bookingRequests: {
      id: string;
      preferredStartAt: string;
      timezone: string;
      status: string;
    }[];
    trialSessions: {
      id: string;
      status: string;
      completedAt: string | null;
      sessionStudent: {
        session: {
          id: string;
          status: string;
          scheduledStart: string;
          scheduledEnd: string;
          durationMinutes: number;
          timezone: string;
          teacher: { user: { displayName: string } };
          subject: { nameAr: string; nameEn: string };
        };
      };
    }[];
  };
};

function toDashboardEntitlement(entitlement: TrialDashboardEntitlement): NonNullable<TrialDashboardEntry["entitlement"]> {
  return {
    id: entitlement.id,
    status: entitlement.status,
    bookingRequests: entitlement.bookingRequests.map((request) => ({
      ...request,
      preferredStartAt: request.preferredStartAt.toISOString(),
    })),
    trialSessions: entitlement.trialSessions.map((trialSession) => {
      const session = trialSession.sessionStudent.session;
      return {
        id: trialSession.id,
        status: trialSession.status,
        completedAt: trialSession.completedAt?.toISOString() ?? null,
        sessionStudent: {
          session: {
            ...session,
            scheduledStart: session.scheduledStart.toISOString(),
            scheduledEnd: session.scheduledEnd.toISOString(),
          },
        },
      };
    }),
  };
}

export async function getTrialDashboardEntries(
  tx: Prisma.TransactionClient,
  input: { academyId: string; actorId: string; studentIds: string[] },
): Promise<TrialDashboardEntry[]> {
  const studentIds = [...new Set(input.studentIds)];
  if (!studentIds.length) return [];

  for (const studentId of studentIds) {
    await ensureAutomaticTrialEntitlement(tx, {
      academyId: input.academyId,
      studentId,
      actorId: input.actorId,
    });
  }

  const entitlements = await tx.trialEntitlement.findMany({
    where: { academyId: input.academyId, studentId: { in: studentIds } },
    orderBy: { createdAt: "desc" },
    select: trialDashboardSelect,
  });
  const entitlementByStudent = new Map<string, TrialDashboardEntitlement>();
  for (const entitlement of entitlements) {
    const current = entitlementByStudent.get(entitlement.studentId);
    if (!current || (current.status !== "AVAILABLE" && entitlement.status === "AVAILABLE")) {
      entitlementByStudent.set(entitlement.studentId, entitlement);
    }
  }

  return Promise.all(studentIds.map(async (studentId) => {
    const entitlement = entitlementByStudent.get(studentId);
    if (entitlement?.status === "AVAILABLE") {
      return {
        studentId,
        eligible: true,
        eligibilityReason: "ELIGIBLE" as const,
        entitlement: toDashboardEntitlement(entitlement),
      };
    }
    const eligibility = await getTrialEligibility(tx, {
      academyId: input.academyId,
      studentId,
    });
    return {
      studentId,
      eligible: eligibility.eligible,
      eligibilityReason: eligibility.reason,
      entitlement: entitlement ? toDashboardEntitlement(entitlement) : null,
    };
  }));
}
