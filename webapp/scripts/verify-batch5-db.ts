/**
 * Batch 5 B5-13 — real-database verification of the Batch 5 invariants, tenant isolation and critical
 * concurrency. DISPOSABLE LOCAL DATABASE ONLY: it writes fixture rows, so it refuses to run unless
 * DATABASE_URL points at localhost/127.0.0.1. Never run it against a shared, staging or production database.
 *
 *   DATABASE_URL=postgresql://postgres@127.0.0.1:55432/zs_verify \
 *     node --require ./scripts/server-only-shim.cjs --import tsx scripts/verify-batch5-db.ts
 *
 * Prints check names and PASS/FAIL only and exits 1 when any check fails. It exercises the real lib/ code
 * paths (settlement, group pay, makeup booking, low credit) against real PostgreSQL constraints and triggers.
 */
import { randomUUID } from "node:crypto";

const url = new URL(process.env.DATABASE_URL ?? "postgresql://invalid");
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  console.error("Refusing to run: DATABASE_URL must point at a disposable local database.");
  process.exit(2);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function main() {
  const { prisma } = await import("../lib/prisma");
  const { creditTeacherForSession, settleGroupTeacherSide, settleApprovedReport } = await import("../lib/reports/settlement-seam");
  const { runSerializable } = await import("../lib/credits/reservation");
  const { createReplacementSession } = await import("../lib/scheduling/replacement");
  const { refreshLowCreditState } = await import("../lib/credits/low-credit");
  const { GROUP_PAYROLL_POLICY_KEY } = await import("../lib/payroll/group-policy");
  const { creditAmountMinor } = await import("../lib/payroll/rates");

  const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
  async function check(name: string, run: () => Promise<boolean | string>) {
    try {
      const outcome = await run();
      results.push({ name, ok: outcome === true, detail: outcome === true ? undefined : String(outcome) });
    } catch (cause) {
      results.push({ name, ok: false, detail: (cause as Error).message.split("\n").slice(-1)[0] });
    }
  }
  async function rejects(run: () => Promise<unknown>, pattern: RegExp): Promise<boolean | string> {
    try {
      await run();
      return "expected the database to refuse it";
    } catch (cause) {
      const text = `${(cause as any)?.code ?? ""} ${(cause as Error).message}`;
      return pattern.test(text) ? true : `unexpected error: ${text.slice(0, 200)}`;
    }
  }

  const run = randomUUID().slice(0, 8);
  const HOUR = 3600_000;
  const DAY = 24 * HOUR;
  const now = new Date();

  async function tenant(label: string) {
    const academy = await prisma.academy.create({ data: { name: `verify-${run}-${label}` } });
    const user = (role: "ADMIN" | "TEACHER" | "STUDENT", name: string) =>
      prisma.user.create({ data: { academyId: academy.id, username: `v_${run}_${label}_${name}`, passwordHash: "x", displayName: name, role } });
    const admin = await user("ADMIN", "admin");
    const teacherUser = await user("TEACHER", "teacher");
    const teacher = await prisma.teacher.create({ data: { academyId: academy.id, userId: teacherUser.id } });
    const subject = await prisma.subject.create({ data: { academyId: academy.id, slug: `s-${run}-${label}`, nameAr: "مادة", nameEn: "Subject" } });
    await prisma.academyTeacherRate.create({ data: { academyId: academy.id, hourlyRateMinor: 10_000, currency: "EGP", effectiveFrom: new Date(now.getTime() - 365 * DAY), createdById: admin.id } });
    const students = [];
    for (const n of [1, 2]) {
      const studentUser = await user("STUDENT", `student${n}`);
      const student = await prisma.student.create({ data: { academyId: academy.id, userId: studentUser.id, isAdult: true } as any });
      const subscription = await prisma.subscription.create({
        data: { academyId: academy.id, studentId: student.id, packageType: "PAY_PER_SESSION", sessionsPurchased: 3, totalAmountMinor: BigInt(3000), currency: "EGP", status: "ACTIVE" } as any,
      });
      const invoice = await prisma.invoice.create({ data: { academyId: academy.id, studentId: student.id, amountMinor: BigInt(3000), currency: "EGP", provider: "PAYMOB", packageType: "PAY_PER_SESSION", sessionsPurchased: 3 } as any });
      await prisma.subscriptionLedger.create({ data: { academyId: academy.id, subscriptionId: subscription.id, invoiceId: invoice.id, entryType: "INITIAL_PURCHASE", sessionsDelta: 3 } });
      await prisma.studentTeacherAssignment.create({ data: { academyId: academy.id, studentId: student.id, teacherId: teacher.id, subjectId: subject.id, createdById: admin.id } as any }).catch(() => null);
      students.push({ student, subscription, invoice, user: studentUser });
    }
    await prisma.teacherSubject.create({ data: { academyId: academy.id, teacherId: teacher.id, subjectId: subject.id } as any }).catch(() => null);
    return { academy, admin, teacher, subject, students };
  }

  async function session(t: Awaited<ReturnType<typeof tenant>>, input: { type?: "PRIVATE" | "GROUP"; start: Date; studentCount?: number; reserve?: boolean }) {
    const picked = t.students.slice(0, input.studentCount ?? 1);
    const created = await prisma.session.create({
      data: {
        academyId: t.academy.id, teacherId: t.teacher.id, subjectId: t.subject.id, sessionType: input.type ?? "PRIVATE",
        scheduledStart: input.start, scheduledEnd: new Date(input.start.getTime() + HOUR), durationMinutes: 60,
        zoomJoinUrl: "https://example.test/j/1", createdById: t.admin.id,
        students: { create: picked.map((entry) => ({ studentId: entry.student.id })) },
      },
    });
    if (input.reserve !== false) {
      for (const entry of picked) {
        await prisma.sessionReservation.create({ data: { academyId: t.academy.id, sessionId: created.id, studentId: entry.student.id, subscriptionId: entry.subscription.id } });
      }
    }
    return created;
  }

  // An approved report as the approval path leaves it: settled and archived (settledAt marks the one settlement).
  async function approvedReport(t: Awaited<ReturnType<typeof tenant>>, sessionId: string, studentId: string, outcome: "ATTENDED" | "STUDENT_ABSENT", settled = true) {
    await prisma.sessionStudent.update({ where: { sessionId_studentId: { sessionId, studentId } }, data: { attendanceStatus: outcome } });
    return prisma.report.create({
      data: {
        academyId: t.academy.id, sessionId, studentId, teacherId: t.teacher.id, reportType: "SESSION_COMPLETION_REPORT",
        attendanceOutcome: outcome, classRemark: "GOOD", summary: "ok", homework: "none", status: "APPROVED", approvedAt: new Date(), approvedById: t.admin.id, ...(settled ? { settledAt: new Date(), archivedAt: new Date() } : {}),
      } as any,
    });
  }

  const A = await tenant("a");
  const B = await tenant("b");

  // ---- Tenant isolation (migration 20261209100000) ----
  await check("tenant: session with another academy's teacher is refused", () =>
    rejects(() => prisma.session.create({ data: { academyId: A.academy.id, teacherId: B.teacher.id, subjectId: A.subject.id, sessionType: "PRIVATE", scheduledStart: now, scheduledEnd: new Date(now.getTime() + HOUR), durationMinutes: 60, zoomJoinUrl: "https://example.test/j", createdById: A.admin.id } }), /Cross-tenant|23514/));
  const pastA = await session(A, { start: new Date(now.getTime() - 2 * DAY) });
  await check("tenant: roster row joining academy A's session to academy B's student is refused", () =>
    rejects(() => prisma.sessionStudent.create({ data: { sessionId: pastA.id, studentId: B.students[0].student.id } }), /Cross-tenant|23514/));
  await check("tenant: reservation on another academy's package is refused", () =>
    rejects(() => prisma.sessionReservation.create({ data: { academyId: A.academy.id, sessionId: pastA.id, studentId: A.students[1].student.id, subscriptionId: B.students[0].subscription.id } }), /Cross-tenant|23514/));
  await check("tenant: lesson ledger row on another academy's package is refused", () =>
    rejects(() => prisma.subscriptionLedger.create({ data: { academyId: A.academy.id, subscriptionId: B.students[0].subscription.id, invoiceId: A.students[0].invoice.id, entryType: "INITIAL_PURCHASE", sessionsDelta: 1 } }), /Cross-tenant|23514/));
  await check("tenant: teacher credit for another academy's teacher is refused", () =>
    rejects(() => prisma.payrollLedger.create({ data: { academyId: A.academy.id, teacherId: B.teacher.id, sessionId: pastA.id, entryType: "SESSION_CREDIT", amountMinor: 100, currency: "EGP", minutesCredited: 60, hourlyRateSnapshotMinor: 100 } as any }), /Cross-tenant|23514/));
  await check("tenant: report about another academy's student is refused", () =>
    rejects(() => prisma.report.create({ data: { academyId: A.academy.id, sessionId: pastA.id, studentId: B.students[0].student.id, teacherId: A.teacher.id, reportType: "SESSION_COMPLETION_REPORT", attendanceOutcome: "ATTENDED", classRemark: "GOOD", summary: "x", homework: "x" } as any }), /Cross-tenant|23514/));
  await check("tenant: moving a row to another academy (UPDATE academy_id) is refused", () =>
    rejects(() => prisma.sessionReservation.updateMany({ where: { sessionId: pastA.id }, data: { academyId: B.academy.id } }), /Cross-tenant|23514/));
  await check("tenant: same-academy writes still succeed", async () => {
    const ok = await session(A, { start: new Date(now.getTime() + 10 * DAY) });
    return Boolean(ok.id);
  });

  // ---- I-1 one active reservation per (session, student) ----
  await check("I-1: a second active reservation for the same session and student is refused", () =>
    rejects(() => prisma.sessionReservation.create({ data: { academyId: A.academy.id, sessionId: pastA.id, studentId: A.students[0].student.id, subscriptionId: A.students[0].subscription.id } }), /P2002|unique/i));

  // ---- I-3 / I-2 deductions ----
  await check("I-3: a lesson deduction without a report or resolution is refused at commit", () =>
    rejects(() => prisma.subscriptionLedger.create({ data: { academyId: A.academy.id, subscriptionId: A.students[0].subscription.id, sessionId: pastA.id, entryType: "SESSION_DEDUCTION", sessionsDelta: -1 } }), /source|deduction|P2010|23514|raise/i));
  const reportA = await approvedReport(A, pastA.id, A.students[0].student.id, "ATTENDED", false); // settled below by settleApprovedReport
  const reportInput = { id: reportA.id, academyId: A.academy.id, sessionId: pastA.id, studentId: A.students[0].student.id, teacherId: A.teacher.id, attendanceOutcome: "ATTENDED" as const };
  await check("I-2/I-4: settling the same approved report twice never deducts or pays twice", async () => {
    await prisma.$transaction((tx) => settleApprovedReport(tx, reportInput));
    await prisma.$transaction((tx) => settleApprovedReport(tx, reportInput)).catch(() => null);
    const deductions = await prisma.subscriptionLedger.count({ where: { sessionId: pastA.id, entryType: "SESSION_DEDUCTION" } });
    const credits = await prisma.payrollLedger.count({ where: { sessionId: pastA.id, entryType: "SESSION_CREDIT" } });
    return deductions === 1 && credits === 1 ? true : `deductions=${deductions} credits=${credits}`;
  });

  // ---- I-4 concurrent teacher credit ----
  const pastA2 = await session(A, { start: new Date(now.getTime() - 3 * DAY) });
  const reportA2 = await approvedReport(A, pastA2.id, A.students[0].student.id, "ATTENDED");
  await check("I-4: eight concurrent credit attempts for one session create exactly one teacher credit", async () => {
    await Promise.all(Array.from({ length: 8 }, () => prisma.$transaction((tx) => creditTeacherForSession(tx, { academyId: A.academy.id, sessionId: pastA2.id, reportId: reportA2.id }))));
    const credits = await prisma.payrollLedger.count({ where: { sessionId: pastA2.id, entryType: "SESSION_CREDIT" } });
    return credits === 1 ? true : `credits=${credits}`;
  });

  // ---- I-5 append-only ----
  await check("I-5: payroll ledger rows cannot be edited", () =>
    rejects(() => prisma.payrollLedger.updateMany({ where: { sessionId: pastA2.id }, data: { amountMinor: 1 } }), /append|raise|P2010/i));
  await check("I-5: lesson ledger rows cannot be deleted", () =>
    rejects(() => prisma.subscriptionLedger.deleteMany({ where: { sessionId: pastA.id } }), /append|raise|P2010/i));
  await check("I-5: report versions cannot be edited", async () => {
    const version = await prisma.reportVersion.create({ data: { academyId: A.academy.id, reportId: reportA.id, version: 1, content: { summary: "ok" }, authorUserId: A.teacher.userId } });
    return rejects(() => prisma.reportVersion.update({ where: { id: version.id }, data: { version: 2 } }), /Append-only|P2010|raise/i);
  });
  await check("I-5: report events cannot be deleted", async () => {
    const event = await prisma.reportEvent.create({ data: { academyId: A.academy.id, reportId: reportA.id, eventType: "APPROVED", actorUserId: A.admin.id, actorRole: "ADMIN" } });
    return rejects(() => prisma.reportEvent.delete({ where: { id: event.id } }), /Append-only|P2010|raise/i);
  });

  // ---- I-8 group pay, concurrency and the D5 policies ----
  async function groupWith(attendance: Array<"ATTENDED" | "STUDENT_ABSENT">) {
    const group = await session(A, { type: "GROUP", start: new Date(now.getTime() - 4 * DAY - Math.random() * DAY), studentCount: 2 });
    let last = null;
    for (const [index, outcome] of attendance.entries()) last = await approvedReport(A, group.id, A.students[index].student.id, outcome);
    return { group, reportId: last!.id };
  }
  async function setPolicy(policy: string | null) {
    if (policy === null) await prisma.academySetting.deleteMany({ where: { academyId: A.academy.id, key: GROUP_PAYROLL_POLICY_KEY } });
    else await prisma.academySetting.upsert({ where: { academyId_key: { academyId: A.academy.id, key: GROUP_PAYROLL_POLICY_KEY } }, create: { academyId: A.academy.id, key: GROUP_PAYROLL_POLICY_KEY, value: policy }, update: { value: policy } });
  }
  const full = creditAmountMinor(60, 10_000);
  const groupCredits = async (sessionId: string) => prisma.payrollLedger.findMany({ where: { sessionId, entryType: "SESSION_CREDIT" }, select: { amountMinor: true } });
  const groupFlags = async (sessionId: string) => prisma.notificationJob.count({ where: { kind: "GROUP_PARTIAL_ATTENDANCE", payload: { path: ["sessionId"], equals: sessionId } } });

  await check("I-8: six concurrent 'last approvals' of a fully attended group pay the teacher once (default policy)", async () => {
    await setPolicy(null);
    const { group, reportId } = await groupWith(["ATTENDED", "ATTENDED"]);
    await Promise.all(Array.from({ length: 6 }, () => prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }))));
    const credits = await groupCredits(group.id);
    return credits.length === 1 && credits[0].amountMinor === full ? true : JSON.stringify(credits);
  });
  await check("D5 default ALL_ATTENDED: partial attendance pays nothing automatically and flags the Admin once", async () => {
    await setPolicy(null);
    const { group, reportId } = await groupWith(["ATTENDED", "STUDENT_ABSENT"]);
    await Promise.all(Array.from({ length: 3 }, () => prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }))));
    const credits = await groupCredits(group.id);
    const flags = await groupFlags(group.id);
    return credits.length === 0 && flags === 1 ? true : `credits=${credits.length} flags=${flags}`;
  });
  await check("D5 FULL_IF_ANY_ATTENDED: one of two attended → one full credit", async () => {
    await setPolicy("FULL_IF_ANY_ATTENDED");
    const { group, reportId } = await groupWith(["ATTENDED", "STUDENT_ABSENT"]);
    await prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }));
    const credits = await groupCredits(group.id);
    return credits.length === 1 && credits[0].amountMinor === full ? true : JSON.stringify(credits);
  });
  await check("D5 PROPORTIONAL: one of two attended → exactly half the credit, once under concurrency", async () => {
    await setPolicy("PROPORTIONAL");
    const { group, reportId } = await groupWith(["ATTENDED", "STUDENT_ABSENT"]);
    await Promise.all(Array.from({ length: 4 }, () => prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }))));
    const credits = await groupCredits(group.id);
    return credits.length === 1 && credits[0].amountMinor === Math.round(full / 2) ? true : JSON.stringify(credits);
  });
  await check("D5 MANUAL_REVIEW: full attendance pays nothing automatically and flags the Admin", async () => {
    await setPolicy("MANUAL_REVIEW");
    const { group, reportId } = await groupWith(["ATTENDED", "ATTENDED"]);
    await prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }));
    return (await groupCredits(group.id)).length === 0 && (await groupFlags(group.id)) === 1;
  });
  await check("D5: changing the policy never alters an existing group credit", async () => {
    await setPolicy("FULL_IF_ANY_ATTENDED");
    const { group, reportId } = await groupWith(["ATTENDED", "STUDENT_ABSENT"]);
    await prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }));
    await setPolicy("PROPORTIONAL");
    await prisma.$transaction((tx) => settleGroupTeacherSide(tx, { academyId: A.academy.id, sessionId: group.id, reportId }));
    const credits = await groupCredits(group.id);
    await setPolicy(null);
    return credits.length === 1 && credits[0].amountMinor === full ? true : JSON.stringify(credits);
  });

  // ---- I-7 makeup chain concurrency ----
  await check("I-7: two concurrent makeup bookings from one absence create exactly one makeup", async () => {
    const source = await session(A, { start: new Date(now.getTime() - 1 * DAY) });
    await prisma.sessionStudent.update({ where: { sessionId_studentId: { sessionId: source.id, studentId: A.students[0].student.id } }, data: { attendanceStatus: "STUDENT_ABSENT" } });
    const attempt = (hours: number) => runSerializable((tx) => createReplacementSession(tx, {
      academyId: A.academy.id, actorId: A.admin.id, actorRole: "ADMIN", sourceSessionId: source.id, teacherId: A.teacher.id, subjectId: A.subject.id,
      sessionType: "PRIVATE", scheduledStart: new Date(now.getTime() + hours * HOUR), scheduledEnd: new Date(now.getTime() + (hours + 1) * HOUR),
      timezone: "Africa/Cairo", zoomJoinUrl: "https://example.test/j/2", studentIds: [A.students[0].student.id], assignmentOverrideReason: "verification fixture",
    } as any));
    const outcomes = await Promise.allSettled([attempt(30), attempt(34)]);
    const made = await prisma.session.count({ where: { replacementForSessionId: source.id, status: "SCHEDULED" } });
    const held = await prisma.sessionReservation.count({ where: { studentId: A.students[0].student.id, status: "RESERVED", session: { replacementForSessionId: source.id } } });
    const reasons = outcomes.filter((o) => o.status === "rejected").map((o) => ((o as PromiseRejectedResult).reason as any)?.code ?? (o as PromiseRejectedResult).reason?.message);
    return made === 1 && held <= 1 ? true : `makeups=${made} held=${held} rejected=${reasons.join(",")}`;
  });

  // ---- I-11 one pending reopening ----
  await check("I-11: a second pending reopening request for the same report is refused", async () => {
    const row = { academyId: A.academy.id, sessionId: pastA.id, studentId: A.students[0].student.id, teacherId: A.teacher.id, requestedById: A.teacher.userId, reason: "late" };
    await prisma.sessionReportReopening.create({ data: row });
    return rejects(() => prisma.sessionReportReopening.create({ data: row }), /P2002|unique/i);
  });

  // ---- I-13 low credit once per episode ----
  await check("I-13: five concurrent low-credit checks open one episode and queue one notice", async () => {
    const studentId = A.students[1].student.id;
    await Promise.all(Array.from({ length: 5 }, () => refreshLowCreditState(prisma, A.academy.id, studentId, now)));
    const student = await prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { lowCreditNotifiedAt: true } });
    const jobs = await prisma.notificationJob.count({ where: { academyId: A.academy.id, kind: { contains: "LOW_CREDIT" } } });
    return student.lowCreditNotifiedAt !== null && jobs === 1 ? true : `notifiedAt=${student.lowCreditNotifiedAt} jobs=${jobs}`;
  });

  for (const result of results) console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.detail ? `  — ${result.detail}` : ""}`);
  const failed = results.filter((result) => !result.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch((cause) => {
  console.error(cause);
  process.exit(1);
});
