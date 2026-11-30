/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminPayrollPanel from "../app/_components/payroll/admin-payroll-panel";

jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
jest.mock("../app/_components/payroll/adjustments-ledger", () => () => null);

test("custom hourly rate form sends major units as integer minor units", async () => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) });
  global.fetch = fetchMock;
  window.confirm = jest.fn().mockReturnValue(true);
  const user = userEvent.setup();
  render(<AdminPayrollPanel teachers={[{ id: "teacher-1", displayName: "Teacher" }]} timeZone="Africa/Cairo" />);

  await user.selectOptions(screen.getAllByLabelText("teacherLabel")[0], "teacher-1");
  fireEvent.change(screen.getByPlaceholderText("rateAmountLabel"), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText("rateEffectiveLabel"), { target: { value: "2026-11-30T12:00" } });
  await user.click(screen.getByRole("button", { name: "addRate" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [, request] = fetchMock.mock.calls[0];
  expect(JSON.parse(request.body)).toEqual(expect.objectContaining({ hourlyRateMinor: 10000, currency: "EGP" }));
});

test("shows current rate source and effective-dated rate history", () => {
  render(
    <AdminPayrollPanel
      teachers={[{
        id: "teacher-1",
        displayName: "Teacher",
        currentRate: { hourlyRateMinor: 12500, currency: "EGP", source: "TEACHER_CUSTOM" },
        customRates: [{ id: "rate-1", hourlyRateMinor: 12500, currency: "EGP", effectiveFrom: new Date("2026-11-01T00:00:00.000Z") }],
        policyHistory: [{ id: "event-1", policyType: "CUSTOM", effectiveFrom: new Date("2026-11-01T00:00:00.000Z") }],
      }]}
      defaultRateHistory={[{ id: "default-1", hourlyRateMinor: 10000, currency: "EGP", effectiveFrom: new Date("2026-10-01T00:00:00.000Z") }]}
      timeZone="Africa/Cairo"
    />,
  );

  expect(screen.getByText("sourceCustom")).toBeTruthy();
  expect(screen.getByText("customRateHistoryTitle")).toBeTruthy();
  expect(screen.getByText("defaultRateHistoryTitle")).toBeTruthy();
});

test("default-rate form confirms changes and sends major units as minor units", async () => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) });
  global.fetch = fetchMock;
  window.confirm = jest.fn().mockReturnValue(true);
  const user = userEvent.setup();
  render(<AdminPayrollPanel teachers={[]} defaultRateHistory={[]} timeZone="Africa/Cairo" />);

  fireEvent.change(screen.getByPlaceholderText("defaultRateAmountLabel"), { target: { value: "100.25" } });
  await user.selectOptions(screen.getAllByLabelText("currencyLabel")[0], "EGP");
  fireEvent.change(screen.getByLabelText("defaultRateEffectiveLabel"), { target: { value: "2026-11-30T12:00" } });
  await user.click(screen.getByRole("button", { name: "saveDefaultRate" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
    "/api/admin/teacher-rates/default",
    expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"hourlyRateMinor":10025'),
    }),
  ));
  expect(window.confirm).toHaveBeenCalled();
});

test("return-to-default records a confirmed policy event for the selected effective date", async () => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) });
  global.fetch = fetchMock;
  window.confirm = jest.fn().mockReturnValue(true);
  const user = userEvent.setup();
  render(
    <AdminPayrollPanel
      teachers={[{ id: "teacher-1", displayName: "Teacher", currentRate: { hourlyRateMinor: 12500, currency: "EGP", source: "TEACHER_CUSTOM" } }]}
      defaultRateHistory={[]}
      timeZone="Africa/Cairo"
    />,
  );

  fireEvent.change(screen.getByLabelText("returnEffectiveLabel Teacher"), { target: { value: "2026-11-30T12:00" } });
  await user.click(screen.getByRole("button", { name: "returnToDefault" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
    "/api/admin/teacher-rates/policy",
    expect.objectContaining({ method: "POST", body: expect.stringContaining('"teacherId":"teacher-1"') }),
  ));
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).effectiveFrom).toBe("2026-11-30T10:00:00.000Z");
  expect(window.confirm).toHaveBeenCalled();
});
