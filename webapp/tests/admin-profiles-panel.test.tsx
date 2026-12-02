/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProfilesPanel from "../app/[locale]/admin/profiles-panel";

jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (() => {
    const translate = (key: string) => key;
    return () => translate;
  })(),
}));
jest.mock("../app/_components/ui/status-badge", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/ui/whatsapp-phone-link", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/[locale]/admin/teacher-flags-cell", () => ({ __esModule: true, default: () => null }));

test("pending teacher approval sends the selected custom-rate currency", async () => {
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{
          id: "user-1",
          username: "teacher",
          displayName: "Teacher",
          isActive: false,
          teacherProfile: { id: "teacher-1", approvalStatus: "PENDING" },
        }],
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: {} }) });
  global.fetch = fetchMock;
  const user = userEvent.setup();
  render(<ProfilesPanel type="teacher" title="Teachers" />);

  await screen.findAllByText("Teacher");
  const currencySelectors = screen.getAllByLabelText("rateCurrency");
  expect(currencySelectors).toHaveLength(3);
  await user.selectOptions(currencySelectors[1], "USD");
  fireEvent.change(screen.getAllByLabelText("hourlyRateOptional")[1], { target: { value: "100.25" } });
  await user.click(screen.getAllByRole("button", { name: "approveTeacher" })[0]);

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(expect.objectContaining({
    rate: expect.objectContaining({ hourlyRateMinor: 10025, currency: "USD" }),
  }));
});

test("Admin student management exposes a Grant Free Trial action", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{
          id: "student-user-1",
          username: "legacy-student",
          displayName: "Legacy Student",
          isActive: true,
          studentProfile: { id: "student-1", guardianId: null, isAdult: true, activeAssignments: [] },
        }],
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });

  render(<ProfilesPanel type="student" title="Students" viewerRole="ADMIN" />);

  expect((await screen.findAllByRole("button", { name: "grantTrial" })).length).toBeGreaterThan(0);
});

test("Supervisor student management does not expose Admin trial grant actions", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{
          id: "student-user-1",
          username: "student",
          displayName: "Student",
          isActive: true,
          studentProfile: { id: "student-1", guardianId: null, isAdult: true, activeAssignments: [] },
        }],
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });

  render(<ProfilesPanel type="student" title="Students" viewerRole="SUPERVISOR" />);

  await screen.findAllByText("Student");
  expect(screen.queryByRole("button", { name: "grantTrial" })).toBeNull();
});

test("Student management search filters the visible records", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: ["Legacy Student", "Other Student"].map((displayName, index) => ({
          id: `student-user-${index}`,
          username: displayName.toLowerCase().replace(" ", "-"),
          displayName,
          isActive: true,
          studentProfile: { id: `student-${index}`, guardianId: null, isAdult: true, activeAssignments: [] },
        })),
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
  const user = userEvent.setup();

  render(<ProfilesPanel type="student" title="Students" viewerRole="ADMIN" />);
  const search = await screen.findByRole("searchbox", { name: "searchStudents" });

  await user.type(search, "Legacy");

  expect(screen.getAllByText("Legacy Student").length).toBeGreaterThan(0);
  expect(screen.queryByText("Other Student")).toBeNull();
});

test("Admin can open trial history and grant an eligible existing Student", async () => {
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{
          id: "student-user-1",
          username: "legacy-student",
          displayName: "Legacy Student",
          isActive: true,
          studentProfile: { id: "student-1", guardianId: null, isAdult: true, activeAssignments: [] },
        }],
      }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [], eligibility: { eligible: true, reason: "ELIGIBLE", existingEntitlementId: null } }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { id: "entitlement-1" } }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{
          id: "entitlement-1",
          source: "AUTOMATIC_NEW_STUDENT",
          status: "AVAILABLE",
          grantReason: null,
          createdAt: "2026-12-01T10:00:00.000Z",
          bookingRequests: [],
          trialSessions: [],
          events: [],
        }],
        eligibility: { eligible: true, reason: "ELIGIBLE", existingEntitlementId: "entitlement-1" },
      }),
    });
  global.fetch = fetchMock;
  const user = userEvent.setup();

  render(<ProfilesPanel type="student" title="Students" viewerRole="ADMIN" />);
  const grantButtons = await screen.findAllByRole("button", { name: "grantTrial" });
  await user.click(grantButtons[0]);
  await screen.findByText("trialEligible");
  const detailGrantButtons = screen.getAllByRole("button", { name: "grantTrial" });
  await user.click(detailGrantButtons[detailGrantButtons.length - 1]);

  await screen.findByText("trialGranted");
  expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({ action: "GRANT", studentId: "student-1" });
});
