/**
 * Batch 6 D9 — audit (default, READ ONLY) and optional recovery of notification jobs the
 * deployed OpenWA build failed after its variables were removed.
 *
 *   npx tsx scripts/whatsapp-failed-audit.ts [--since=2026-12-09T08:00:00Z]
 *   npx tsx scripts/whatsapp-failed-audit.ts --since=<ISO> --kinds=SESSION_REMINDER,SESSION_START --apply
 *
 * Prints kinds, counts and times only (never names, phones or message content). `--apply`
 * requires both `--since` and `--kinds`; it re-queues (PENDING, due now, the unused attempt
 * returned) only the rows selected by lib/messaging/failed-recovery.ts, re-checking every
 * condition inside one transaction. The worker's send-time rules then cancel anything
 * that is no longer valid. CREDENTIALS / ACCOUNT_SECURITY_NOTICE are listed for manual
 * follow-up and never re-queued. Uses DATABASE_URL from the process env, then `.env`.
 */
import "dotenv/config";

import { Client } from "pg";

import { NOT_CONFIGURED_FAILURE, planFailedJobRecovery, type FailedJobRow } from "../lib/messaging/failed-recovery";

function arg(name: string): string | undefined {
  return process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
}

async function main() {
  const apply = process.argv.includes("--apply");
  const sinceArg = arg("since");
  const kinds = (arg("kinds") ?? "").split(",").map((kind) => kind.trim()).filter(Boolean);
  if (apply && (!sinceArg || !kinds.length)) throw new Error("--apply needs --since=<ISO> and --kinds=<KIND,...>.");
  const since = sinceArg ? new Date(sinceArg) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(since.getTime())) throw new Error("--since is not a valid date.");

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{
      id: string; kind: string; status: string; last_error: string | null; provider_message_id: string | null; updated_at: Date;
    }>(
      `SELECT id, kind, status::text AS status, last_error, provider_message_id, updated_at
         FROM notification_jobs
        WHERE status = 'FAILED' AND last_error = $1 AND updated_at >= $2`,
      [NOT_CONFIGURED_FAILURE, since],
    );
    const jobs: FailedJobRow[] = rows.map((row) => ({
      id: row.id, kind: row.kind, status: row.status, lastError: row.last_error,
      providerMessageId: row.provider_message_id, updatedAt: row.updated_at,
    }));
    const plan = planFailedJobRecovery(jobs, { kinds, since });
    const times = jobs.map((job) => job.updatedAt.getTime());
    console.info(`Jobs failed with "${NOT_CONFIGURED_FAILURE}" since ${since.toISOString()}: ${jobs.length}`);
    if (times.length) console.info(`First failure ${new Date(Math.min(...times)).toISOString()}, last ${new Date(Math.max(...times)).toISOString()}`);
    for (const [kind, count] of Object.entries(plan.byKind).sort()) console.info(`  ${kind}: ${count}`);
    console.info(`Manual follow-up (never re-queued; re-issue credentials from the Admin UI): ${plan.manual.length}`);
    console.info(`Selected for re-queue (${kinds.join(",") || "no kinds given"}): ${plan.requeue.length}`);
    if (!apply) {
      console.info("Read-only run. Nothing was changed.");
      return;
    }
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE notification_jobs
          SET status = 'PENDING', scheduled_for = now(), last_error = NULL,
              attempts = GREATEST(attempts - 1, 0), updated_at = now()
        WHERE id = ANY($1::uuid[]) AND status = 'FAILED' AND last_error = $2 AND provider_message_id IS NULL`,
      [plan.requeue.map((job) => job.id), NOT_CONFIGURED_FAILURE],
    );
    await client.query("COMMIT");
    console.info(`Re-queued: ${result.rowCount}`);
  } catch (cause) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw cause;
  } finally {
    await client.end();
  }
}

main().catch((cause) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
});
