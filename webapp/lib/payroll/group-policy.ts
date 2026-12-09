import type { Prisma } from "../../generated/prisma/client";

/**
 * Group session teacher pay policy (Batch 5 D5, owner final directive). Chosen per academy by its Admin in
 * academy settings and read inside the settlement transaction at the moment the group's pay is decided, so
 * a later change never recalculates a credit that already exists (settled payroll is never touched).
 * Student attendance and credit settlement stay per student under every policy.
 *
 * - ALL_ATTENDED (default, the behavior before this setting existed): the full session credit only when every
 *   student attended; partial attendance goes to the Admin as GROUP_PARTIAL_ATTENDANCE.
 * - FULL_IF_ANY_ATTENDED: the full session credit when at least one student attended.
 * - PROPORTIONAL: the session credit × attended / rostered, half-up in minor units.
 * - MANUAL_REVIEW: nothing automatic; every group with attendance goes to the Admin to decide.
 * Nobody attended: no pay under every policy (A1).
 */
export const GROUP_PAYROLL_POLICIES = ["ALL_ATTENDED", "FULL_IF_ANY_ATTENDED", "PROPORTIONAL", "MANUAL_REVIEW"] as const;
export type GroupPayrollPolicy = (typeof GROUP_PAYROLL_POLICIES)[number];
export const GROUP_PAYROLL_POLICY_KEY = "group_payroll_policy";
export const DEFAULT_GROUP_PAYROLL_POLICY: GroupPayrollPolicy = "ALL_ATTENDED";

type SettingsClient = { academySetting: Pick<Prisma.TransactionClient["academySetting"], "findUnique"> };

export function isGroupPayrollPolicy(value: unknown): value is GroupPayrollPolicy {
  return typeof value === "string" && (GROUP_PAYROLL_POLICIES as readonly string[]).includes(value);
}

export async function getGroupPayrollPolicy(client: SettingsClient, academyId: string): Promise<GroupPayrollPolicy> {
  const setting = await client.academySetting.findUnique({
    where: { academyId_key: { academyId, key: GROUP_PAYROLL_POLICY_KEY } },
    select: { value: true },
  });
  return isGroupPayrollPolicy(setting?.value) ? setting.value : DEFAULT_GROUP_PAYROLL_POLICY;
}

export type GroupPayDecision =
  | { kind: "NONE" }
  | { kind: "FULL" }
  | { kind: "PROPORTIONAL"; attended: number; total: number }
  | { kind: "MANUAL" };

/** The pay decision once every roster report is approved (`complete`); before that nothing is decided. */
export function decideGroupPay(policy: GroupPayrollPolicy, summary: { complete: boolean; attended: number; total: number }): GroupPayDecision {
  if (!summary.complete || summary.attended === 0 || summary.total === 0) return { kind: "NONE" };
  switch (policy) {
    case "FULL_IF_ANY_ATTENDED":
      return { kind: "FULL" };
    case "PROPORTIONAL":
      return summary.attended === summary.total ? { kind: "FULL" } : { kind: "PROPORTIONAL", attended: summary.attended, total: summary.total };
    case "MANUAL_REVIEW":
      return { kind: "MANUAL" };
    case "ALL_ATTENDED":
    default:
      return summary.attended === summary.total ? { kind: "FULL" } : { kind: "MANUAL" };
  }
}

/** attended/total of a full credit, half-up in integer minor units (same rounding as the session credit). */
export function proportionalAmountMinor(fullAmountMinor: number, attended: number, total: number): number {
  return Math.floor((2 * fullAmountMinor * attended + total) / (2 * total));
}
