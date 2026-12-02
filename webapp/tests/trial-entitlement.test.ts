import { grantAdditionalTrialEntitlement, grantAutomaticTrialEntitlement } from "../lib/trials/grant-entitlement";

describe("free trial entitlement grants", () => {
  test("new Student automatic grant is replay-idempotent", async () => {
    const existing = {
      id: "entitlement-1",
      academyId: "academy-1",
      studentId: "student-1",
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantReason: null,
      grantedById: null,
    };
    const tx = {
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn(),
        createMany: jest.fn(),
      },
      trialEvent: {
        create: jest.fn(),
      },
    };

    await expect(
      grantAutomaticTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "admin-1",
      }),
    ).resolves.toEqual(existing);
    expect(tx.trialEntitlement.create).not.toHaveBeenCalled();
    expect(tx.trialEvent.create).not.toHaveBeenCalled();
  });

  test("a genuinely new Student grant creates entitlement and audit event", async () => {
    const created = {
      id: "entitlement-1",
      academyId: "academy-1",
      studentId: "student-1",
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantReason: null,
      grantedById: null,
    };
    const tx = {
      trialEntitlement: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(created),
        create: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      trialEvent: {
        create: jest.fn().mockResolvedValue({ id: "event-1" }),
      },
      invoice: { findFirst: jest.fn().mockResolvedValue(null) },
      subscriptionLedger: { findFirst: jest.fn().mockResolvedValue(null) },
    };

    await expect(
      grantAutomaticTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "admin-1",
      }),
    ).resolves.toEqual(created);
    expect(tx.trialEntitlement.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          academyId: "academy-1",
          studentId: "student-1",
          source: "AUTOMATIC_NEW_STUDENT",
          status: "AVAILABLE",
        }),
        skipDuplicates: true,
      }),
    );
    expect(tx.trialEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entitlementId: "entitlement-1",
          actorUserId: "admin-1",
          eventType: "ENTITLEMENT_GRANTED",
        }),
      }),
    );
  });

  test("Admin-authorized additional grant requires a reason", async () => {
    const tx = {
      trialEntitlement: { create: jest.fn() },
      trialEvent: { create: jest.fn() },
    };

    await expect(
      grantAdditionalTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "admin-1",
        reason: "   ",
      }),
    ).rejects.toMatchObject({ code: "INVALID_TRIAL_GRANT_REASON" });
  });

  test("Admin-authorized additional grant creates audited entitlement", async () => {
    const created = {
      id: "entitlement-2",
      academyId: "academy-1",
      studentId: "student-1",
      source: "ADMIN_AUTHORIZED",
      status: "AVAILABLE",
      grantReason: "No-show approved by Admin",
      grantedById: "admin-1",
    };
    const tx = {
      trialEntitlement: { create: jest.fn().mockResolvedValue(created) },
      trialEvent: { create: jest.fn().mockResolvedValue({ id: "event-2" }) },
    };

    await expect(
      grantAdditionalTrialEntitlement(tx as never, {
        academyId: "academy-1",
        studentId: "student-1",
        actorId: "admin-1",
        reason: "No-show approved by Admin",
      }),
    ).resolves.toEqual(created);
    expect(tx.trialEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "ADDITIONAL_OPPORTUNITY_GRANTED",
          reason: "No-show approved by Admin",
        }),
      }),
    );
  });
});
