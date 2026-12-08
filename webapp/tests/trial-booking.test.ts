import { createTrialRequest } from "../lib/trials/requests";
import { createTrialSession } from "../lib/trials/scheduling";

describe("trial booking requests", () => {
  test("trial duration rejects sessions longer than 720 minutes", async () => {
    await expect(createTrialSession({} as never, {
      actorId: "admin-1",
      actorRole: "ADMIN",
      academyId: "academy-1",
      requestId: "request-1",
      teacherId: "teacher-1",
      subjectId: "subject-1",
      scheduledStart: new Date("2026-12-10T10:00:00.000Z"),
      scheduledEnd: new Date("2026-12-11T00:00:00.000Z"),
      timezone: "Africa/Cairo",
      zoomJoinUrl: "https://zoom.us/j/12345678901",
    })).rejects.toMatchObject({ code: "INVALID_TRIAL_SESSION_TIME" });
  });
  test("trial scheduling reserves no paid credit", async () => {
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      user: {
  findMany: jest.fn().mockResolvedValue([
    { id: "teacher-user-1" },
    { id: "student-user-1" },
    { id: "guardian-user-1" },
  ]),
},
      trialBookingRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: "request-1",
          status: "PENDING",
          entitlementId: "entitlement-1",
          entitlement: { id: "entitlement-1", academyId: "academy-1", studentId: "student-1", status: "AVAILABLE" },
        }),
        update: jest.fn(),
      },
      trialEntitlement: {
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      sessionStudent: { findUnique: jest.fn().mockResolvedValue({ id: "session-student-1" }) },
      trialSession: { create: jest.fn().mockResolvedValue({ id: "trial-session-1" }) },
      trialEvent: { create: jest.fn() },
      academySetting: { findUnique: jest.fn().mockResolvedValue(null) },
      notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 6 }) },
      teacher: { findFirst: jest.fn().mockResolvedValue({ approvalStatus: "APPROVED" }) },
      teacherSubject: { findFirst: jest.fn().mockResolvedValue({ id: "teacher-subject-1" }) },
      student: { findMany: jest.fn().mockResolvedValue([{ id: "student-1" }]) },
      studentTeacherAssignment: { findMany: jest.fn().mockResolvedValue([{ studentId: "student-1" }]) },
      billingSubscription: { findMany: jest.fn().mockResolvedValue([]) },
      session: {
        ...({} as object),
        create: jest.fn().mockResolvedValue({ id: "session-1" }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          teacher: { userId: "teacher-user-1" },
          students: [{
            student: {
              userId: "student-user-1",
              guardian: { userId: "guardian-user-1" },
            },
          }],
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    await expect(createTrialSession(tx as never, {
      actorId: "admin-1",
      actorRole: "ADMIN",
      academyId: "academy-1",
      requestId: "request-1",
      teacherId: "teacher-1",
      subjectId: "subject-1",
      scheduledStart: new Date("2026-12-10T10:00:00.000Z"),
      scheduledEnd: new Date("2026-12-10T11:00:00.000Z"),
      timezone: "Africa/Cairo",
      zoomJoinUrl: "https://zoom.us/j/12345678901",
    })).resolves.toMatchObject({ id: "session-1" });
    expect(tx.session.create).toHaveBeenCalled();
    const jobs = tx.notificationJob.createMany.mock.calls[0][0].data;
    expect(jobs).toHaveLength(6);
    expect(jobs.map((job: { recipientUserId: string }) => job.recipientUserId)).toEqual([
      "teacher-user-1",
      "teacher-user-1",
      "student-user-1",
      "student-user-1",
      "guardian-user-1",
      "guardian-user-1",
    ]);
    expect(jobs.map((job: { kind: string }) => job.kind)).toEqual([
      "SESSION_REMINDER",
      "SESSION_START",
      "SESSION_REMINDER",
      "SESSION_START",
      "SESSION_REMINDER",
      "SESSION_START",
    ]);
    expect(JSON.stringify(jobs)).not.toContain("zoom.us");
    expect(tx.notificationJob.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(tx.notificationJob.createMany).toHaveBeenCalledTimes(2);

const trialJobs =
  tx.notificationJob.createMany.mock.calls[1][0].data;

expect(trialJobs).toHaveLength(3);

expect(trialJobs).toEqual(
  expect.arrayContaining(
    [
      "teacher-user-1",
      "student-user-1",
      "guardian-user-1",
    ].map((recipientUserId) =>
      expect.objectContaining({
        academyId: "academy-1",
        sessionId: "session-1",
        kind: "TRIAL_SCHEDULED",
        recipientUserId,
        dedupKey:
          `TRIAL_SCHEDULED:trial-session-1:${recipientUserId}`,
      }),
    ),
  ),
);

expect(JSON.stringify(trialJobs)).not.toContain("zoom.us");
  });

  test("Admin can schedule an available entitlement without a student booking request", async () => {
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      user: {
  findMany: jest.fn().mockResolvedValue([
    { id: "teacher-user-1" },
    { id: "student-user-1" },
  ]),
},
      trialBookingRequest: { findFirst: jest.fn().mockResolvedValue(null) },
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValue({
          id: "entitlement-1",
          academyId: "academy-1",
          studentId: "student-1",
          status: "AVAILABLE",
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      trialSession: { create: jest.fn().mockResolvedValue({ id: "trial-session-1" }) },
      trialEvent: { create: jest.fn() },
      academySetting: { findUnique: jest.fn().mockResolvedValue(null) },
      notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 6 }) },
      teacher: { findFirst: jest.fn().mockResolvedValue({ approvalStatus: "APPROVED" }) },
      teacherSubject: { findFirst: jest.fn().mockResolvedValue({ id: "teacher-subject-1" }) },
      student: { findMany: jest.fn().mockResolvedValue([{ id: "student-1" }]) },
      studentTeacherAssignment: { findMany: jest.fn().mockResolvedValue([{ studentId: "student-1" }]) },
      billingSubscription: { findMany: jest.fn().mockResolvedValue([]) },
      sessionStudent: { findUnique: jest.fn().mockResolvedValue({ id: "session-student-1" }) },
      session: {
        create: jest.fn().mockResolvedValue({ id: "session-1" }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          teacher: { userId: "teacher-user-1" },
          students: [{ student: { userId: "student-user-1", guardian: null } }],
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    await expect(createTrialSession(tx as never, {
      actorId: "admin-1",
      actorRole: "ADMIN",
      academyId: "academy-1",
      entitlementId: "entitlement-1",
      teacherId: "teacher-1",
      subjectId: "subject-1",
      scheduledStart: new Date("2026-12-10T10:00:00.000Z"),
      scheduledEnd: new Date("2026-12-10T11:00:00.000Z"),
      timezone: "Africa/Cairo",
      zoomJoinUrl: "https://zoom.us/j/12345678901",
    } as never)).resolves.toMatchObject({ id: "session-1" });
    expect(tx.trialEntitlement.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "entitlement-1", academyId: "academy-1", status: "AVAILABLE" },
        data: { status: "SCHEDULED" },
      }),
    );
    expect(tx.trialEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "SESSION_SCHEDULED",
          entitlementId: "entitlement-1",
          trialSessionId: "trial-session-1",
        }),
      }),
    );
    expect(tx.notificationJob.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            sessionId: "session-1",
            recipientUserId: "teacher-user-1",
            kind: "SESSION_REMINDER",
            dedupKey: "SESSION_REMINDER:session-1:teacher-user-1",
          }),
          expect.objectContaining({
            sessionId: "session-1",
            recipientUserId: "student-user-1",
            kind: "SESSION_START",
            dedupKey: "SESSION_START:session-1:student-user-1",
          }),
        ]),
        skipDuplicates: true,
      }),
    );
  });
  test("a competing schedule cannot claim an entitlement twice", async () => {
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      trialBookingRequest: { findFirst: jest.fn().mockResolvedValue(null) },
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValue({
          id: "entitlement-1",
          academyId: "academy-1",
          studentId: "student-1",
          status: "AVAILABLE",
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      teacher: { findFirst: jest.fn().mockResolvedValue({ approvalStatus: "APPROVED" }) },
      teacherSubject: { findFirst: jest.fn().mockResolvedValue({ id: "teacher-subject-1" }) },
      student: { findMany: jest.fn().mockResolvedValue([{ id: "student-1" }]) },
      studentTeacherAssignment: { findMany: jest.fn().mockResolvedValue([{ studentId: "student-1" }]) },
      billingSubscription: { findMany: jest.fn().mockResolvedValue([]) },
      session: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    };

    await expect(createTrialSession(tx as never, {
      actorId: "admin-1",
      actorRole: "ADMIN",
      academyId: "academy-1",
      entitlementId: "entitlement-1",
      teacherId: "teacher-1",
      subjectId: "subject-1",
      scheduledStart: new Date("2026-12-10T10:00:00.000Z"),
      scheduledEnd: new Date("2026-12-10T11:00:00.000Z"),
      timezone: "Africa/Cairo",
      zoomJoinUrl: "https://zoom.us/j/12345678901",
    } as never)).rejects.toMatchObject({ code: "TRIAL_REQUEST_CONFLICT" });
    expect(tx.session.create).not.toHaveBeenCalled();
  });
  test("Student can request self trial", async () => {
    const entitlement = { id: "entitlement-1", academyId: "academy-1", studentId: "student-1", status: "AVAILABLE" };
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      user: {
  findMany: jest.fn()
    .mockResolvedValueOnce([
      { id: "admin-1" },
      { id: "supervisor-1" },
    ])
    .mockResolvedValueOnce([
      { id: "admin-1" },
      { id: "supervisor-1" },
    ])
    .mockResolvedValueOnce([
      { id: "user-1" },
    ]),
},

notificationJob: {
  createMany: jest.fn().mockResolvedValue({
    count: 1,
  }),
},
      student: { findFirst: jest.fn().mockResolvedValue({ id: "student-1", academyId: "academy-1", guardianId: null, userId: "user-1" }) },
      trialEntitlement: { findFirst: jest.fn().mockResolvedValue(entitlement), update: jest.fn() },
      trialBookingRequest: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "request-1", entitlementId: "entitlement-1", status: "PENDING" }),
        create: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      trialEvent: { create: jest.fn().mockResolvedValue({ id: "event-1" }) },
    };

    await expect(createTrialRequest(tx as never, {
      actorUserId: "user-1",
      role: "STUDENT",
      academyId: "academy-1",
      studentId: "student-1",
      preferredStartAt: new Date("2026-12-10T10:00:00.000Z"),
      timezone: "Africa/Cairo",
    })).resolves.toMatchObject({ status: "PENDING" });
    expect(tx.notificationJob.createMany).toHaveBeenCalledTimes(2);

expect(tx.notificationJob.createMany).toHaveBeenNthCalledWith(
  1,
  {
    data: expect.arrayContaining([
      expect.objectContaining({
        kind: "TRIAL_REQUESTED",
        recipientUserId: "admin-1",
      }),
      expect.objectContaining({
        kind: "TRIAL_REQUESTED",
        recipientUserId: "supervisor-1",
      }),
    ]),
    skipDuplicates: true,
  },
);

expect(tx.notificationJob.createMany).toHaveBeenNthCalledWith(
  2,
  {
    data: [
      expect.objectContaining({
        kind: "TRIAL_REQUEST_RECEIVED",
        recipientUserId: "user-1",
        dedupKey: "TRIAL_REQUEST_RECEIVED:request-1:user-1",
      }),
    ],
    skipDuplicates: true,
  },
);
  });

  test("Guardian cannot request an unrelated child", async () => {
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      student: { findFirst: jest.fn().mockResolvedValue(null) },
      trialEntitlement: { findFirst: jest.fn() },
      trialBookingRequest: { findFirst: jest.fn(), create: jest.fn() },
      trialEvent: { create: jest.fn() },
    };

    await expect(createTrialRequest(tx as never, {
      actorUserId: "guardian-1",
      role: "GUARDIAN",
      academyId: "academy-1",
      studentId: "student-1",
      preferredStartAt: new Date("2026-12-10T10:00:00.000Z"),
      timezone: "Africa/Cairo",
    })).rejects.toMatchObject({ code: "TRIAL_STUDENT_FORBIDDEN" });
  });

  test("duplicate active request returns a conflict", async () => {
    const entitlement = { id: "entitlement-1", academyId: "academy-1", studentId: "student-1", status: "AVAILABLE" };
    const tx = {
      // Batch 5: trial scheduling records a CREATED session event in the same transaction.
      sessionEvent: { create: jest.fn().mockResolvedValue({}) },
      student: { findFirst: jest.fn().mockResolvedValue({ id: "student-1", academyId: "academy-1", guardianId: "guardian-profile-1", userId: "user-1" }) },
      trialEntitlement: { findFirst: jest.fn().mockResolvedValue(entitlement) },
      trialBookingRequest: { findFirst: jest.fn().mockResolvedValue({ id: "existing-request", status: "PENDING" }), create: jest.fn() },
      trialEvent: { create: jest.fn() },
    };

    await expect(createTrialRequest(tx as never, {
      actorUserId: "user-1",
      role: "STUDENT",
      academyId: "academy-1",
      studentId: "student-1",
      preferredStartAt: new Date("2026-12-10T10:00:00.000Z"),
      timezone: "Africa/Cairo",
    })).rejects.toMatchObject({ code: "TRIAL_REQUEST_CONFLICT" });
  });
});
