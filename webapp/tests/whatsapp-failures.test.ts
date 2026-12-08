/**
 * Admin WhatsApp page: recent delivery failures with who and why, so the Admin can act
 * (fix a phone number, re-check the provider). Ids, names and provider errors only.
 */
import { getRecentWhatsAppFailures, WHATSAPP_FAILURE_LOOKBACK_DAYS } from "../lib/messaging/failures";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({ prisma: { notificationJob: { findMany: jest.fn() } } }));

test("lists the academy's FAILED jobs from the look-back window, newest first, capped", async () => {
  const now = new Date("2026-12-06T10:00:00Z");
  jest.mocked(prisma.notificationJob.findMany).mockResolvedValue([] as never);

  await getRecentWhatsAppFailures("academy-1", now);

  const args = jest.mocked(prisma.notificationJob.findMany).mock.calls[0][0]!;
  expect(WHATSAPP_FAILURE_LOOKBACK_DAYS).toBe(7);
  expect(args.where).toEqual({
    academyId: "academy-1",
    status: "FAILED",
    scheduledFor: { gte: new Date("2026-11-29T10:00:00.000Z") },
  });
  expect(args.orderBy).toEqual({ scheduledFor: "desc" });
  expect(args.take).toBe(50);
  expect(JSON.stringify(args.select)).not.toMatch(/payload|password|adminMessage/i);
});
