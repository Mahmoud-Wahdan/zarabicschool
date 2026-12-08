/**
 * Owner directive 2026-12-06: session WhatsApp messages say who the class is with and
 * how long it is, in Arabic and English. A guardian sees only their own children from
 * the roster. Fully mocked: no database and no messaging provider are touched.
 */
import { composeJobMessage } from "../lib/worker/notifications";

jest.mock("../lib/messaging/provider", () => ({ getMessagingProvider: jest.fn() }));
jest.mock("../lib/messaging/readiness", () => ({ isWhatsAppDeliveryReady: async () => true }));
jest.mock("../lib/reports/session1-ready", () => ({ isSession1ReportsReady: async () => true }));
jest.mock("../lib/prisma", () => ({ prisma: {} }));

const minute = 60 * 1000;

beforeEach(() => {
  process.env.APP_PUBLIC_URL = "https://app.example.test";
});

const roster = [
  { student: { userId: "s1-u", guardian: { userId: "g1-u" }, user: { displayName: "Maryam" } } },
  { student: { userId: "s2-u", guardian: { userId: "g2-u" }, user: { displayName: "Yusuf" } } },
  { student: { userId: "s3-u", guardian: { userId: "g1-u" }, user: { displayName: "Adam" } } },
];

function job(kind: string, role: string, userId: string, language: "ar" | "en", startOffsetMinutes: number) {
  const start = new Date(Date.now() + startOffsetMinutes * minute);
  return {
    id: "job-1",
    kind,
    sessionId: "session-1",
    recipientUser: { id: userId, role, phone: "+10000000000", isActive: true, preferredLanguage: language, timezone: "UTC" },
    session: {
      scheduledStart: start,
      scheduledEnd: new Date(start.getTime() + 45 * minute),
      timezone: "UTC",
      status: "SCHEDULED",
      subject: { nameAr: "قرآن", nameEn: "Quran" },
      teacher: { userId: "t-u", user: { displayName: "Hemmat" } },
      students: roster,
    },
  } as never;
}

describe("SESSION_REMINDER names the people and the duration", () => {
  test.each([
    ["en", "Students: Maryam, Yusuf, Adam", "Duration: 45 minutes"],
    ["ar", "الطلاب: Maryam، Yusuf، Adam", "المدة: 45 دقيقة"],
  ] as const)("teacher (%s) sees every student and the duration", (language, students, duration) => {
    const message = composeJobMessage(job("SESSION_REMINDER", "TEACHER", "t-u", language, 120), 30);
    expect(message).toContain(students);
    expect(message).toContain(duration);
    expect(message).not.toContain("Hemmat");
  });

  test.each([
    ["en", "Teacher: Hemmat"],
    ["ar", "المعلم: Hemmat"],
  ] as const)("student (%s) sees the teacher, not the other students", (language, teacher) => {
    const message = composeJobMessage(job("SESSION_REMINDER", "STUDENT", "s2-u", language, 120), 30);
    expect(message).toContain(teacher);
    expect(message).not.toContain("Maryam");
  });

  test.each([
    ["en", "For: Maryam, Adam"],
    ["ar", "الطالب: Maryam، Adam"],
  ] as const)("guardian (%s) sees only their own children", (language, children) => {
    const message = composeJobMessage(job("SESSION_REMINDER", "GUARDIAN", "g1-u", language, 120), 30);
    expect(message).toContain(children);
    expect(message).not.toContain("Yusuf");
    expect(message).toContain("Hemmat");
  });

  test("an open window links the platform join route, never a raw meeting link", () => {
    const message = composeJobMessage(job("SESSION_REMINDER", "STUDENT", "s1-u", "en", 10), 30);
    expect(message).toContain("https://app.example.test/api/sessions/session-1/join");
    expect(message).not.toMatch(/zoom\.us/);
  });
});

describe("late-start messages", () => {
  test.each([
    ["en", "*Your class has not started yet*", "Students: Maryam, Yusuf, Adam"],
    ["ar", "*لم تبدأ حصتك بعد*", "الطلاب: Maryam، Yusuf، Adam"],
  ] as const)("teacher late-start (%s) has a heading, students and the join link", (language, heading, students) => {
    const message = composeJobMessage(job("TEACHER_LATE_START", "TEACHER", "t-u", language, -3), 30);
    expect(message).toContain(heading);
    expect(message).toContain(students);
    expect(message).toContain("https://app.example.test/api/sessions/session-1/join");
  });

  test.each([
    ["en", "*Class not started*", "Teacher: Hemmat"],
    ["ar", "*حصة لم تبدأ*", "المعلم: Hemmat"],
  ] as const)("Admin escalation (%s) has a heading and names the teacher", (language, heading, teacher) => {
    const message = composeJobMessage(job("TEACHER_LATE_START_ADMIN", "ADMIN", "a-u", language, -10), 30);
    expect(message).toContain(heading);
    expect(message).toContain(teacher);
  });
});

test.each([
  ["en", "For: Maryam, Adam"],
  ["ar", "الطالب: Maryam، Adam"],
] as const)("trial confirmation to a guardian (%s) names the child", (language, children) => {
  const message = composeJobMessage(job("TRIAL_SCHEDULED", "GUARDIAN", "g1-u", language, 24 * 60), 30);
  expect(message).toContain(children);
  expect(message).not.toContain("Yusuf");
});
