jest.mock("../lib/prisma", () => ({
  prisma: { sessionChangeRequest: { count: jest.fn() } },
}));

import { prisma } from "../lib/prisma";
import { getPendingSessionChangeRequestCount } from "../lib/dashboard/supervisor-change-requests";

describe("getPendingSessionChangeRequestCount", () => {
  test("returns the count for pending requests in the requested academy", async () => {
    jest.mocked(prisma.sessionChangeRequest.count).mockResolvedValue(4);

    await expect(getPendingSessionChangeRequestCount("academy-123")).resolves.toBe(4);
    expect(prisma.sessionChangeRequest.count).toHaveBeenCalledWith({
      where: { academyId: "academy-123", status: "PENDING" },
    });
  });
});
