/** @jest-environment jsdom */
/**
 * Session Issues in the teacher's report form (owner, 2026-12-09): checkboxes with stable ids and optional
 * details replace the raw JSON box. Teachers never type JSON; older reports' free-form entries are shown
 * read-only and kept on resubmission; unchecking everything clears the field.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import ReportForm, { type ExistingReport } from "../app/[locale]/teacher/sessions/[id]/report/report-form";
import { SESSION_REPORT_CONTENT } from "../lib/reports/report-language";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));
jest.mock("../app/[locale]/teacher/sessions/[id]/report/report-attachments", () => () => null);

const en = SESSION_REPORT_CONTENT.en;
const remarks = [{ slug: "great", labels: { en: "Great", ar: "ممتاز" } }];

function renderForm(initial: ExistingReport | null = null) {
  return render(
    <ReportForm sessionId="s1" studentId="st1" classRemarkOptions={remarks} defaultLanguage="en" initial={initial} attachments={[]} />,
  );
}

const existing = (operationalEvents: unknown): ExistingReport => ({
  id: "r1",
  status: "REJECTED",
  attendanceOutcome: "ATTENDED",
  classRemark: "great",
  summary: "Read chapter one",
  homework: "Page 3",
  notes: "",
  operationalEvents,
  rejectionReason: "Please add details",
  language: "en",
});

let fetchMock: jest.Mock;
beforeEach(() => {
  fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ data: { id: "r1" } }) }));
  global.fetch = fetchMock as unknown as typeof fetch;
});

function postedIssues() {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return JSON.parse(String(init.body)).operationalEvents;
}

function fillRequired() {
  // A new report has no preset attendance answer (owner, 2026-12-10).
  const attended = screen.queryByRole("radio", { name: en.attendanceAttended });
  if (attended) fireEvent.click(attended);
  const remark = screen.getAllByRole("combobox").find((select) => select.querySelector('option[value="great"]'))!;
  fireEvent.change(remark, { target: { value: "great" } });
  const [summary, homework] = screen.getAllByRole("textbox");
  fireEvent.change(summary, { target: { value: "Read chapter one" } });
  fireEvent.change(homework, { target: { value: "Page 3" } });
}

test("shows the seven issues as checkboxes with the helper text and no JSON box", () => {
  renderForm();
  expect(screen.getByRole("group", { name: new RegExp(en.sessionIssuesLabel) })).toBeTruthy();
  for (const label of Object.values(en.sessionIssueOptions)) expect(screen.getByRole("checkbox", { name: label })).toBeTruthy();
  expect(screen.getByText(en.sessionIssuesHint)).toBeTruthy();
  expect(screen.getByRole("textbox", { name: new RegExp(en.sessionIssuesDetailsLabel) })).toBeTruthy();
  expect(screen.queryByPlaceholderText(/late_entry_minutes/)).toBeNull();
});

test("submits the selected stable ids and the details", async () => {
  renderForm();
  fillRequired();
  fireEvent.click(screen.getByRole("checkbox", { name: en.sessionIssueOptions.AUDIO_VIDEO }));
  fireEvent.click(screen.getByRole("checkbox", { name: en.sessionIssueOptions.STUDENT_LATE }));
  fireEvent.change(screen.getByRole("textbox", { name: new RegExp(en.sessionIssuesDetailsLabel) }), { target: { value: "Mic cut out" } });
  fireEvent.submit(screen.getByRole("checkbox", { name: en.sessionIssueOptions.OTHER }).closest("form")!);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(postedIssues()).toEqual({ issues: ["STUDENT_LATE", "AUDIO_VIDEO"], details: "Mic cut out" });
});

test("no issues is a valid report", async () => {
  renderForm();
  fillRequired();
  fireEvent.submit(screen.getByRole("checkbox", { name: en.sessionIssueOptions.OTHER }).closest("form")!);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(postedIssues()).toEqual({});
});

test("editing restores the stored selections and details", () => {
  renderForm(existing({ issues: ["TEACHER_CONNECTION"], details: "Router restart" }));
  expect((screen.getByRole("checkbox", { name: en.sessionIssueOptions.TEACHER_CONNECTION }) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByRole("checkbox", { name: en.sessionIssueOptions.OTHER }) as HTMLInputElement).checked).toBe(false);
  expect((screen.getByRole("textbox", { name: new RegExp(en.sessionIssuesDetailsLabel) }) as HTMLTextAreaElement).value).toBe("Router restart");
});

test("an older report's free-form entries are shown read-only and kept on resubmission", async () => {
  renderForm(existing({ late_entry_minutes: 5 }));
  expect(screen.getByText(en.sessionIssuesLegacyLabel)).toBeTruthy();
  expect(screen.getByText(/late_entry_minutes/)).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: en.sessionIssueOptions.SESSION_LINK }));
  fireEvent.submit(screen.getByRole("checkbox", { name: en.sessionIssueOptions.OTHER }).closest("form")!);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(postedIssues()).toEqual({ late_entry_minutes: 5, issues: ["SESSION_LINK"] });
});
