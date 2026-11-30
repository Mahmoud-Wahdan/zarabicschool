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
