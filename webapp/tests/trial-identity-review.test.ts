import { resolveApplicationIdentityReview } from "../lib/trials/identity-review";

describe("public trial identity review", () => {
  test("a unique unmatched applicant needs no identity review", async () => {
    const tx = {
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };

    await expect(
      resolveApplicationIdentityReview(tx as never, {
        academyId: "academy-1",
        role: "STUDENT",
        phone: "+201000000001",
        email: "applicant@example.com",
      }),
    ).resolves.toEqual({
      status: "NOT_REQUIRED",
      reason: null,
    });
  });

  test("a phone match requires staff review", async () => {
    const tx = {
      user: {
        findMany: jest.fn()
          .mockResolvedValueOnce([{ id: "user-1", phone: "+201000000001", email: null }])
          .mockResolvedValueOnce([]),
      },
    };

    await expect(
      resolveApplicationIdentityReview(tx as never, {
        academyId: "academy-1",
        role: "STUDENT",
        phone: "+201000000001",
        email: null,
      }),
    ).resolves.toEqual({
      status: "REVIEW_REQUIRED",
      reason: "PHONE_MATCH",
    });
  });

  test("conflicting phone and email identities are flagged", async () => {
    const tx = {
      user: {
        findMany: jest.fn()
          .mockResolvedValueOnce([{ id: "user-1", phone: "+201000000001", email: null }])
          .mockResolvedValueOnce([{ id: "user-2", phone: null, email: "same@example.com" }]),
      },
    };

    await expect(
      resolveApplicationIdentityReview(tx as never, {
        academyId: "academy-1",
        role: "STUDENT",
        phone: "+201000000001",
        email: "same@example.com",
      }),
    ).resolves.toEqual({
      status: "REVIEW_REQUIRED",
      reason: "PHONE_EMAIL_CONFLICT",
    });
  });

  // Owner directive 2026-12-06 §7: one person may legitimately hold another role (a
  // teacher who is also a guardian), so only accounts of the applicant's role count.
  test("phone and email are matched only against accounts of the applicant's role", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    await resolveApplicationIdentityReview({ user: { findMany } } as never, {
      academyId: "academy-1",
      role: "TEACHER",
      phone: "+201000000001",
      email: " Same@Example.com ",
    });
    expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { academyId: "academy-1", role: "TEACHER", phone: "+201000000001", isActive: true },
    }));
    expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { academyId: "academy-1", role: "TEACHER", email: { equals: "same@example.com", mode: "insensitive" }, isActive: true },
    }));
  });

  test("a phone match without an email still requires review", async () => {
    const findMany = jest.fn().mockResolvedValueOnce([{ id: "user-1" }]);
    await expect(resolveApplicationIdentityReview({ user: { findMany } } as never, {
      academyId: "academy-1",
      role: "GUARDIAN",
      phone: "+201000000001",
      email: null,
    })).resolves.toEqual({ status: "REVIEW_REQUIRED", reason: "PHONE_MATCH" });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where).not.toHaveProperty("email");
  });

  test("public submission never overwrites or links a matched account", async () => {
    const tx = {
      user: { findMany: jest.fn().mockResolvedValue([{ id: "existing-user", phone: "+201000000001", email: null }]) },
    };

    const review = await resolveApplicationIdentityReview(tx as never, {
      academyId: "academy-1",
      role: "STUDENT",
      phone: "+201000000001",
      email: null,
    });
    expect(review.status).toBe("REVIEW_REQUIRED");
  });
});
