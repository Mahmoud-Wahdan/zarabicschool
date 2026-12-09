/** @jest-environment jsdom */
/**
 * Batch 6 D6: the WhatsApp page shows the persisted gateway state (status, last working
 * connection, outage, restarts, worker check) and an operational "Resume sending" action
 * for a restriction — a real POST, never a read-only view.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import WhatsAppAdminPanel from "../app/_components/whatsapp/whatsapp-admin-panel";
import { EMPTY_GATEWAY_STATE, type GatewayState } from "../lib/messaging/gateway-state";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key),
  useLocale: () => "en",
}));
jest.mock("../app/_components/auth/step-up", () => ({ useStepUp: () => ({ dialog: null, fetchWithStepUp: jest.fn() }) }));

const base = { ready: true, initialContactNumber: "", recipients: [], timeZone: "Africa/Cairo", locale: "en" };

function renderPanel(state: GatewayState | null) {
  return render(<WhatsAppAdminPanel {...base} initialState={state} now="2026-12-09T10:10:00.000Z" />);
}

test("shows the recorded status, outage and restart budget", () => {
  renderPanel({
    ...EMPTY_GATEWAY_STATE,
    status: "FAILED",
    outageSince: "2026-12-09T10:00:00.000Z",
    lastWorkingAt: "2026-12-09T09:59:00.000Z",
    restartAttempts: ["2026-12-09T10:05:00.000Z"],
    workerTickAt: "2026-12-09T10:09:00.000Z",
  });
  expect(screen.getByText("statusWords.FAILED")).toBeTruthy();
  expect(screen.getByText("outageSince")).toBeTruthy();
  expect(screen.getByText(/restartsValue .*"count":1.*"max":3/)).toBeTruthy();
  expect(screen.queryByText("workerStale")).toBeNull();
});

test("flags manual action and a stale worker", () => {
  renderPanel({ ...EMPTY_GATEWAY_STATE, status: "SCAN_QR_CODE", manualActionRequired: true, workerTickAt: "2026-12-09T09:00:00.000Z" });
  expect(screen.getByText("manualAction")).toBeTruthy();
  expect(screen.getByText("workerStale")).toBeTruthy();
});

test("explains when nothing is recorded yet", () => {
  renderPanel(null);
  expect(screen.getByText("stateUnknown")).toBeTruthy();
});

test("Resume sending posts the action and confirms", async () => {
  // jsdom has no Response; the panel only reads `ok`.
  const fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ data: { resumed: true } }) }));
  global.fetch = fetchMock as unknown as typeof fetch;
  renderPanel({ ...EMPTY_GATEWAY_STATE, status: "WORKING", restricted: { at: "2026-12-09T10:00:00.000Z", reason: "banned" }, workerTickAt: "2026-12-09T10:09:00.000Z" });
  fireEvent.click(screen.getByRole("button", { name: "resume" }));
  await waitFor(() => expect(screen.getByText("resumed")).toBeTruthy());
  expect(fetchMock).toHaveBeenCalledWith("/api/admin/whatsapp/gateway", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ action: "resume" }),
  }));
  expect(screen.queryByRole("button", { name: "resume" })).toBeNull();
});
