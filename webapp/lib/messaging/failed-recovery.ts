/**
 * Batch 6 D9: which FAILED jobs may be re-queued after the OpenWA variables were removed
 * from the deployed worker. Pure; used by scripts/whatsapp-failed-audit.ts.
 *
 * A row qualifies only when it provably never reached a gateway: the deployed adapter
 * returned NOT_CONFIGURED_FAILURE before sending anything, and no provider id exists.
 * Direct-send kinds are never re-queued (a temporary password is not stored; the
 * security notice goes to an old number the queue does not keep) — they are reported
 * for manual follow-up. The worker's send-time checks still cancel anything no longer
 * valid (ended sessions, the 08:00 daily-schedule cut-off, inactive recipients, …).
 */
export const NOT_CONFIGURED_FAILURE = "OpenWA is not configured.";
const DIRECT_SEND_KINDS = new Set(["CREDENTIALS", "ACCOUNT_SECURITY_NOTICE"]);

export type FailedJobRow = {
  id: string;
  kind: string;
  status: string;
  lastError: string | null;
  providerMessageId: string | null;
  updatedAt: Date;
};

export function planFailedJobRecovery(rows: FailedJobRow[], options: { kinds: string[]; since: Date }) {
  const candidates = rows.filter((job) =>
    job.status === "FAILED" &&
    job.lastError === NOT_CONFIGURED_FAILURE &&
    job.providerMessageId === null &&
    job.updatedAt.getTime() >= options.since.getTime());
  const byKind: Record<string, number> = {};
  for (const job of candidates) byKind[job.kind] = (byKind[job.kind] ?? 0) + 1;
  const kinds = new Set(options.kinds);
  return {
    byKind,
    requeue: candidates.filter((job) => kinds.has(job.kind) && !DIRECT_SEND_KINDS.has(job.kind)),
    manual: candidates.filter((job) => DIRECT_SEND_KINDS.has(job.kind)),
  };
}
