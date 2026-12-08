import { createTrialRequest } from "../lib/trials/requests";
import { grantAutomaticTrialEntitlement } from "../lib/trials/grant-entitlement";

describe("free trial eligibility", () => {
  const automaticEntitlement = {
    id: "entitlement-1",
    academyId: "academy-1",
    studentId: "student-1",
    source: "AUTOMATIC_NEW_STUDENT",
    status: "AVAILABLE",
  };

  test("zero-credit Student with paid enrollment history is not automatically eligible", async () => {
    const tx = {
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(automaticEntitlement),
      },
      trialEvent: { create: jest.fn() },
      invoice: { findFirst: jest.fn().mockResolvedValue({ id: "paid-invoice-1" }) },
      subscriptionLedger: { findFirst: jest.fn().mockResolvedValue({ id: "purchase-ledger-1" }) },
    };

    await expect(
      grantAutomaticTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "student-user-1",
      }),
    ).resolves.toBeNull();
    expect(tx.trialEntitlement.create).not.toHaveBeenCalled();
    expect(tx.trialEvent.create).not.toHaveBeenCalled();
  });

  test("a previously granted trial is not recreated after its opportunity is consumed", async () => {
    const consumed = {
      ...automaticEntitlement,
      status: "COMPLETED",
    };
    const tx = {
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(consumed),
        create: jest.fn().mockResolvedValue(automaticEntitlement),
      },
      trialEvent: { create: jest.fn() },
      invoice: { findFirst: jest.fn().mockResolvedValue(null) },
      subscriptionLedger: { findFirst: jest.fn().mockResolvedValue(null) },
    };

    await expect(
      grantAutomaticTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "student-user-1",
      }),
    ).resolves.toBeNull();
    expect(tx.trialEntitlement.create).not.toHaveBeenCalled();
    expect(tx.trialEvent.create).not.toHaveBeenCalled();
  });

  test("a concurrent duplicate grant reuses the winner without another audit event", async () => {
    const winner = { ...automaticEntitlement };
    const tx = {
      trialEntitlement: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(winner),
        create: jest.fn().mockResolvedValue({ ...automaticEntitlement, id: "duplicate" }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      trialEvent: { create: jest.fn() },
      invoice: { findFirst: jest.fn().mockResolvedValue(null) },
      subscriptionLedger: { findFirst: jest.fn().mockResolvedValue(null) },
    };

    await expect(
      grantAutomaticTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "student-user-1",
      }),
    ).resolves.toEqual(winner);
    expect(tx.trialEntitlement.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(tx.trialEvent.create).not.toHaveBeenCalled();
  });

  test("a concurrent pending request is reported as a conflict", async () => {
    const tx = {
      student: {
        findFirst: jest.fn().mockResolvedValue({ id: "student-1" }),
      },
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValue(automaticEntitlement),
      },
      trialEvent: { create: jest.fn() },
      trialBookingRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: "duplicate-request",
          entitlementId: automaticEntitlement.id,
          status: "PENDING",
        }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    await expect(
      createTrialRequest(tx as never, {
        actorUserId: "student-user-1",
        role: "STUDENT",
        academyId: "academy-1",
        studentId: "student-1",
        preferredStartAt: new Date(Date.now() + 60 * 60 * 1000),
        timezone: "UTC",
      }),
    ).rejects.toMatchObject({ code: "TRIAL_REQUEST_CONFLICT" });
    expect(tx.trialBookingRequest.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(tx.trialEvent.create).not.toHaveBeenCalled();
  });

  test("linked Guardian can request for an eligible existing Student without an entitlement id", async () => {
    const request = {
      id: "request-1",
      entitlementId: automaticEntitlement.id,
      status: "PENDING",
    };
    const tx = {
      student: {
        findFirst: jest.fn().mockResolvedValue({ id: "student-1" }),
      },
      trialEntitlement: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(automaticEntitlement),
        create: jest.fn().mockResolvedValue(automaticEntitlement),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      trialEvent: { create: jest.fn().mockResolvedValue({ id: "event-1" }) },
      trialBookingRequest: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(request),
        create: jest.fn().mockResolvedValue(request),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      invoice: { findFirst: jest.fn().mockResolvedValue(null) },
      subscriptionLedger: { findFirst: jest.fn().mockResolvedValue(null) },
      // Staff lookup, then each enqueue re-checks its recipients are active.
      user: {
        findMany: jest.fn()
          .mockResolvedValueOnce([{ id: "admin-1" }])
          .mockResolvedValueOnce([{ id: "admin-1" }])
          .mockResolvedValueOnce([{ id: "guardian-user-1" }]),
      },
      notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };

    await expect(
      createTrialRequest(tx as never, {
        actorUserId: "guardian-user-1",
        role: "GUARDIAN",
        academyId: "academy-1",
        studentId: "student-1",
        preferredStartAt: new Date(Date.now() + 60 * 60 * 1000),
        timezone: "America/New_York",
      }),
    ).resolves.toEqual(request);
    expect(tx.trialEntitlement.createMany).toHaveBeenCalledTimes(1);
    // Staff are told about the request and the requester gets a receipt.
    expect(tx.notificationJob.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ recipientUserId: "admin-1", kind: "TRIAL_REQUESTED" })],
    }));
    expect(tx.notificationJob.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ recipientUserId: "guardian-user-1", kind: "TRIAL_REQUEST_RECEIVED" })],
    }));
    expect(tx.trialBookingRequest.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entitlementId: automaticEntitlement.id,
          requestedByUserId: "guardian-user-1",
        }),
      }),
    );
  });
});
