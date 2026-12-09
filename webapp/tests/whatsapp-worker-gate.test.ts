/**
 * Batch 6: worker queue protection. A gateway that is not sendable claims nothing (jobs
 * stay PENDING, attempts untouched); a session that drops or an account restriction
 * mid-tick stops the rest of the tick; unconfirmed sends are FAILED and never re-armed.
 * Retry delays, throttles and send-time rules are unchanged.
 */
import { DELIVERY_UNCONFIRMED, LEGACY_OPENWA_UNCONFIRMED, WORKER_INTERRUPTED } from "../lib/messaging/errors";
import { markGatewayRestricted, superviseGateway } from "../lib/messaging/gateway-monitor";
import { getMessagingProvider } from "../lib/messaging/provider";
import { prisma } from "../lib/prisma";
import { processDueNotificationJobs, processLateReportNotifications, recoverStaleProcessingJobs } from "../lib/worker/notifications";

jest.mock("../lib/messaging/provider", () => ({ getMessagingProvider: jest.fn() }));
jest.mock("../lib/messaging/gateway-monitor", () => ({ superviseGateway: jest.fn(), markGatewayRestricted: jest.fn() }));
jest.mock("../lib/messaging/readiness", () => ({ isWhatsAppDeliveryReady: async () => true }));
jest.mock("../lib/reports/session1-ready", () => ({ isSession1ReportsReady: async () => true }));
jest.mock("../lib/prisma", () => ({ prisma: {
  academySetting: { findUnique: jest.fn().mockResolvedValue(null) },
  notificationJob: { count: jest.fn(), findMany: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  session: { findMany: jest.fn() },
} }));

const db = jest.mocked(prisma, { shallow: false });
const job = (id: string) => ({
  id, academyId: "academy", sessionId: null, kind: "ADMIN_MESSAGE_TEST", attempts: 0, payload: null,
  recipientUser: { id: `user-${id}`, role: "TEACHER", isActive: true, phone: "+201111111111", preferredLanguage: "en", timezone: "Africa/Cairo" },
});

let sendText: jest.Mock;
const originalUrl = process.env.APP_PUBLIC_URL;

beforeEach(() => {
  jest.clearAllMocks();
  process.env.APP_PUBLIC_URL = "https://school.example";
  sendText = jest.fn();
  jest.mocked(getMessagingProvider).mockReturnValue({ sendText } as never);
  jest.mocked(superviseGateway).mockResolvedValue({ sendable: true });
  db.notificationJob.count.mockResolvedValue(0);
  db.notificationJob.updateMany.mockResolvedValue({ count: 1 });
  db.notificationJob.update.mockResolvedValue({ id: "x" } as never);
  db.notificationJob.findMany.mockResolvedValueOnce([job("j1"), job("j2")] as never).mockResolvedValue([]);
});
afterAll(() => {
  if (originalUrl === undefined) delete process.env.APP_PUBLIC_URL;
  else process.env.APP_PUBLIC_URL = originalUrl;
});

function updateFor(id: string) {
  return db.notificationJob.update.mock.calls.find(([args]) => args.where.id === id)?.[0].data;
}

test("a gateway that is not sendable claims and sends nothing", async () => {
  jest.mocked(superviseGateway).mockResolvedValue({ sendable: false });
  await processDueNotificationJobs(new Date());
  expect(db.notificationJob.findMany).not.toHaveBeenCalled();
  expect(db.notificationJob.updateMany).not.toHaveBeenCalled();
  expect(sendText).not.toHaveBeenCalled();
});

test("a session that drops mid-tick holds the job and stops the tick", async () => {
  sendText.mockResolvedValue({ ok: false, waitingForSession: true, transient: true, error: "WhatsApp session is not ready." });
  await processDueNotificationJobs(new Date());
  expect(sendText).toHaveBeenCalledTimes(1);
  expect(updateFor("j1")).toMatchObject({ status: "PENDING", attempts: { decrement: 1 } });
  expect(updateFor("j2")).toBeUndefined();
});

test("an account restriction pauses sending, keeps the job PENDING and stops the tick", async () => {
  sendText.mockResolvedValue({ ok: false, restricted: true, error: "WhatsApp account restricted; sending paused." });
  await processDueNotificationJobs(new Date());
  expect(markGatewayRestricted).toHaveBeenCalledWith("WhatsApp account restricted; sending paused.", expect.any(Date));
  expect(updateFor("j1")).toMatchObject({ status: "PENDING", attempts: { decrement: 1 } });
  expect(sendText).toHaveBeenCalledTimes(1);
});

test("an unconfirmed send is FAILED with the neutral reason and not retried", async () => {
  sendText.mockResolvedValueOnce({ ok: false, uncertain: true, error: DELIVERY_UNCONFIRMED }).mockResolvedValue({ ok: true, providerMessageId: "m2", providerSessionId: "primary" });
  await processDueNotificationJobs(new Date());
  expect(updateFor("j1")).toEqual({ status: "FAILED", lastError: DELIVERY_UNCONFIRMED });
  expect(updateFor("j2")).toMatchObject({ status: "SENT", providerMessageId: "m2", providerSessionId: "primary" });
});

test("gateway acceptance is not reported as WhatsApp delivery: deliveryStatus waits for the SERVER ack", async () => {
  sendText.mockResolvedValue({ ok: true, providerMessageId: "m1", providerSessionId: "primary" });
  await processDueNotificationJobs(new Date());
  expect(updateFor("j1")).not.toHaveProperty("deliveryStatus");
  expect(updateFor("j1")).toMatchObject({ status: "SENT", providerMessageId: "m1" });
});

test("report nudges are never re-armed after an unconfirmed (new or legacy) or interrupted send", async () => {
  db.session.findMany.mockResolvedValue([]);
  await processLateReportNotifications(new Date());
  const rearm = db.notificationJob.updateMany.mock.calls[0][0]!;
  expect(rearm.where).toMatchObject({
    OR: [{ lastError: null }, { lastError: { notIn: [DELIVERY_UNCONFIRMED, LEGACY_OPENWA_UNCONFIRMED, WORKER_INTERRUPTED] } }],
  });
});

test("stale PROCESSING jobs keep the existing no-resend text", async () => {
  await recoverStaleProcessingJobs(new Date());
  expect(db.notificationJob.updateMany.mock.calls[0][0]!.data).toEqual({ status: "FAILED", lastError: WORKER_INTERRUPTED });
});
