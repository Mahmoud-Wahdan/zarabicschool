/**
 * Owner directive 2026-12-06: the pre-session WhatsApp reminder is fixed at T−120
 * (independent of the Admin join window), and the teacher late-start reminder moves
 * from T+5 to T+3. Fully mocked: no database and no messaging provider are touched.
 */
import { PUT } from "../app/api/admin/settings/join-window/route";
import { requireApiRole } from "../lib/dal";
import { enqueueSessionJobs, SESSION_REMINDER_LEAD_MINUTES } from "../lib/notifications/session-jobs";
import { prisma } from "../lib/prisma";
import { composeJobMessage, processLateStartAlerts } from "../lib/worker/notifications";

jest.mock("../lib/dal", () => ({ requireApiRole: jest.fn() }));
jest.mock("../lib/request", () => ({
  requireSameOrigin: () => null,
  errorResponse: jest.fn(),
}));
jest.mock("../lib/messaging/provider", () => ({ getMessagingProvider: jest.fn() }));
jest.mock("../lib/messaging/readiness", () => ({ isWhatsAppDeliveryReady: async () => true }));
jest.mock("../lib/reports/session1-ready", () => ({ isSession1ReportsReady: async () => true }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
    academySetting: { upsert: jest.fn(), findUnique: jest.fn() },
    session: { findMany: jest.fn() },
    sessionJoinClick: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
    notificationJob: { createMany: jest.fn(), updateMany: jest.fn() },
  },
}));

const minute = 60 * 1000;

beforeEach(() => {
  jest.clearAllMocks();
  process.env.APP_PUBLIC_URL = "https://app.example.test";
});

describe("pre-session reminder at T−120", () => {
  function makeTx(joinWindowSetting: unknown) {
    return {
      academySetting: { findUnique: jest.fn().mockResolvedValue(joinWindowSetting) },
      notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
  }

  test.each([null, { value: 5 }, { value: 120 }])(
    "reminder is T−120 and start is T+0 for every recipient, whatever the join window (%p)",
    async (setting) => {
      const tx = makeTx(setting);
      const start = new Date("2027-01-10T15:00:00.000Z");
      await enqueueSessionJobs(tx as never, "academy-1", "session-1", start, "teacher-u", ["student-u", "student-u"], ["guardian-u"]);

      expect(SESSION_REMINDER_LEAD_MINUTES).toBe(120);
      const { data, skipDuplicates } = tx.notificationJob.createMany.mock.calls[0][0];
      expect(skipDuplicates).toBe(true);
      const reminders = data.filter((job: { kind: string }) => job.kind === "SESSION_REMINDER");
      const starts = data.filter((job: { kind: string }) => job.kind === "SESSION_START");
      expect(reminders.map((job: { recipientUserId: string }) => job.recipientUserId).sort()).toEqual(["guardian-u", "student-u", "teacher-u"]);
      for (const job of reminders) {
        expect(job.scheduledFor.toISOString()).toBe("2027-01-10T13:00:00.000Z");
        expect(job.dedupKey).toBe(`SESSION_REMINDER:session-1:${job.recipientUserId}`);
      }
      expect(starts).toHaveLength(3);
      for (const job of starts) expect(job.scheduledFor.toISOString()).toBe(start.toISOString());
      // The join-window setting is no longer read when queueing reminders.
      expect(tx.academySetting.findUnique).not.toHaveBeenCalled();
    },
  );

  test("saving the join window no longer moves queued reminders", async () => {
    jest.mocked(requireApiRole).mockResolvedValue({ user: { academyId: "academy-1" }, error: null } as never);
    jest.mocked(prisma.academySetting.upsert).mockResolvedValue({} as never);
    const response = await PUT(new Request("https://app.example.test/api/admin/settings/join-window", {
      method: "PUT",
      body: JSON.stringify({ minutes: 45 }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { minutes: 45 } });
    expect(prisma.academySetting.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.notificationJob.updateMany).not.toHaveBeenCalled();
  });

  function reminderJob(language: "ar" | "en", start: Date) {
    return {
      id: "job-1",
      kind: "SESSION_REMINDER",
      sessionId: "session-1",
      recipientUser: { id: "u1", role: "STUDENT", phone: "+10000000000", isActive: true, preferredLanguage: language, timezone: "UTC" },
      session: {
        scheduledStart: start,
        scheduledEnd: new Date(start.getTime() + 60 * minute),
        timezone: "UTC",
        status: "SCHEDULED",
        subject: { nameAr: "قرآن", nameEn: "Quran" },
      },
    } as never;
  }

  test.each(["en", "ar"] as const)("at T−120 with a 30-minute window the %s copy says when joining opens and has no link", (language) => {
    const message = composeJobMessage(reminderJob(language, new Date(Date.now() + 120 * minute)), 30);
    expect(message).not.toContain("/api/sessions/session-1/join");
    expect(message).toContain(language === "en" ? "The join link opens 30 minutes before the class." : "سيتم فتح رابط الدخول قبل الحصة بـ 30 دقيقة.");
    expect(message).not.toContain(language === "en" ? "ready to join" : "يمكنك الدخول إلى الحصة");
  });

  test.each(["en", "ar"] as const)("with a 120-minute window the %s copy says joining is available and links the platform", (language) => {
    const message = composeJobMessage(reminderJob(language, new Date(Date.now() + 119 * minute)), 120);
    expect(message).toContain("https://app.example.test/api/sessions/session-1/join");
    expect(message).toContain(language === "en" ? "Your class is ready to join through the platform." : "يمكنك الدخول إلى الحصة من خلال المنصة.");
  });
});

describe("teacher late-start reminder at T+3", () => {
  const now = new Date("2027-01-10T15:03:00.000Z");

  function session(id: string, startedMinutesAgo: number) {
    return {
      id,
      academyId: "academy-1",
      scheduledStart: new Date(now.getTime() - startedMinutesAgo * minute),
      teacher: { userId: `teacher-${id}`, user: { isActive: true } },
    };
  }

  test("scan starts at T+3 from the scheduled start", async () => {
    jest.mocked(prisma.session.findMany).mockResolvedValue([] as never);
    await processLateStartAlerts(now, "academy-1");
    const where = jest.mocked(prisma.session.findMany).mock.calls[0][0]!.where as { scheduledStart: { lte: Date; gte: Date } };
    expect(where.scheduledStart.lte.toISOString()).toBe("2027-01-10T15:00:00.000Z");
    expect(where.scheduledStart.gte.toISOString()).toBe("2027-01-10T14:03:00.000Z");
  });

  test("T+3 without a click queues only the teacher reminder; a click skips it; T+10 adds the Admin alert", async () => {
    jest.mocked(prisma.session.findMany).mockResolvedValue([session("late3", 3), session("clicked", 4), session("late10", 10)] as never);
    jest.mocked(prisma.sessionJoinClick.findMany).mockResolvedValue([{ sessionId: "clicked" }] as never);
    jest.mocked(prisma.user.findMany).mockResolvedValue([{ id: "admin-1" }] as never);
    jest.mocked(prisma.notificationJob.createMany).mockResolvedValue({ count: 3 } as never);

    await processLateStartAlerts(now, "academy-1");

    const { data, skipDuplicates } = jest.mocked(prisma.notificationJob.createMany).mock.calls[0][0] as {
      data: { kind: string; sessionId: string; recipientUserId: string; dedupKey: string }[];
      skipDuplicates: boolean;
    };
    expect(skipDuplicates).toBe(true);
    expect(data.map((job) => job.dedupKey).sort()).toEqual([
      "TEACHER_LATE_START:late10:teacher-late10",
      "TEACHER_LATE_START:late3:teacher-late3",
      "TEACHER_LATE_START_ADMIN:late10:admin-1",
    ]);
  });
});
