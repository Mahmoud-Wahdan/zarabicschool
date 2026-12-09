/**
 * Batch 6: session history never presents gateway acceptance as WhatsApp delivery.
 * ACCEPTED = WAHA took the message (no WhatsApp evidence yet); SENT / DELIVERED / READ /
 * FAILED come only from signed message.ack webhooks.
 */
import { notificationState } from "../lib/sessions/history";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({ prisma: {} }));

test.each([
  [{ status: "PENDING", deliveryStatus: null }, "QUEUED"],
  [{ status: "PROCESSING", deliveryStatus: null }, "QUEUED"],
  [{ status: "SENT", deliveryStatus: null }, "ACCEPTED"],
  [{ status: "SENT", deliveryStatus: "SENT" }, "SENT"],
  [{ status: "SENT", deliveryStatus: "DELIVERED" }, "DELIVERED"],
  [{ status: "SENT", deliveryStatus: "READ" }, "READ"],
  [{ status: "SENT", deliveryStatus: "FAILED" }, "FAILED"],
  [{ status: "FAILED", deliveryStatus: null }, "FAILED"],
  [{ status: "CANCELLED", deliveryStatus: null }, "CANCELLED"],
])("%o is shown as %s", (row, state) => {
  expect(notificationState(row)).toBe(state);
});
