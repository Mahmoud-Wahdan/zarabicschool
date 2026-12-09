/**
 * Batch 6 D9: recovery of jobs the deployed OpenWA build failed after its variables were
 * removed. Only rows that provably never reached any gateway (the adapter returned
 * "OpenWA is not configured." before any request, and no provider id exists), only
 * worker-sent kinds the owner names, only failures since the given time.
 */
import { NOT_CONFIGURED_FAILURE, planFailedJobRecovery, type FailedJobRow } from "../lib/messaging/failed-recovery";

const since = new Date("2026-12-09T08:00:00Z");
const row = (id: string, extra: Partial<FailedJobRow> = {}): FailedJobRow => ({
  id,
  kind: "SESSION_REMINDER",
  status: "FAILED",
  lastError: NOT_CONFIGURED_FAILURE,
  providerMessageId: null,
  updatedAt: new Date("2026-12-09T09:00:00Z"),
  ...extra,
});

test("selects only never-accepted failures of the named kinds since the cut-off", () => {
  const plan = planFailedJobRecovery([
    row("ok"),
    row("other-kind", { kind: "ANNOUNCEMENT" }),
    row("old", { updatedAt: new Date("2026-12-08T23:00:00Z") }),
    row("other-error", { lastError: "Recipient has no phone number." }),
    row("has-id", { providerMessageId: "m1" }),
    row("not-failed", { status: "SENT" }),
  ], { kinds: ["SESSION_REMINDER"], since });
  expect(plan.requeue.map((job) => job.id)).toEqual(["ok"]);
});

test("direct-send kinds are never re-queued, even when named", () => {
  const plan = planFailedJobRecovery(
    [row("c", { kind: "CREDENTIALS" }), row("s", { kind: "ACCOUNT_SECURITY_NOTICE" })],
    { kinds: ["CREDENTIALS", "ACCOUNT_SECURITY_NOTICE"], since },
  );
  expect(plan.requeue).toEqual([]);
  expect(plan.manual.map((job) => job.id)).toEqual(["c", "s"]);
});

test("the report groups every candidate by kind", () => {
  const plan = planFailedJobRecovery([row("a"), row("b"), row("c", { kind: "DAILY_SCHEDULE" })], { kinds: [], since });
  expect(plan.byKind).toEqual({ SESSION_REMINDER: 2, DAILY_SCHEDULE: 1 });
  expect(plan.requeue).toEqual([]);
});
