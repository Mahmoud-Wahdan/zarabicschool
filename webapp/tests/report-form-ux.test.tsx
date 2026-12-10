/** @jest-environment jsdom */
/**
 * Session report form after the teacher audit (owner, 2026-12-10): attendance has no preset
 * answer, errors sit on the field that needs fixing, files are picked with a localized button,
 * and a successful submit offers the next owed report. The attendance lock and every server
 * rule are unchanged.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import ReportForm, { type ExistingReport } from "../app/[locale]/teacher/sessions/[id]/report/report-form";
import { SESSION_REPORT_CONTENT } from "../lib/reports/report-language";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key),
  useLocale: () => "en",
}));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));
jest.mock("../app/[locale]/teacher/sessions/[id]/report/report-attachments", () => () => null);

const en = SESSION_REPORT_CONTENT.en;
const remarks = [{ slug: "great", labels: { en: "Great", ar: "ممتاز" } }];
const next = { href: "/teacher/sessions/s2/report?studentId=st2", name: "Lina" };

let fetchMock: jest.Mock;
beforeEach(() => {
  fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ data: { id: "r1" } }) }));
  global.fetch = fetchMock as unknown as typeof fetch;
});

function renderForm(initial: ExistingReport | null = null) {
  return render(<ReportForm sessionId="s1" studentId="st1" classRemarkOptions={remarks} defaultLanguage="en" initial={initial} attachments={[]} next={next} />);
}

function fillText() {
  fireEvent.change(screen.getByRole("combobox", { name: en.classRemarkLabel }), { target: { value: "great" } });
  fireEvent.change(screen.getByRole("textbox", { name: en.summaryLabel }), { target: { value: "Read chapter one" } });
  fireEvent.change(screen.getByRole("textbox", { name: en.homeworkLabel }), { target: { value: "Page 3" } });
}

test("a new report asks for attendance with no answer chosen", () => {
  renderForm();
  const attended = screen.getByRole("radio", { name: en.attendanceAttended }) as HTMLInputElement;
  const absent = screen.getByRole("radio", { name: en.attendanceAbsent }) as HTMLInputElement;
  expect(attended.checked).toBe(false);
  expect(absent.checked).toBe(false);
});

test("submitting without attendance marks that field and sends nothing", () => {
  renderForm();
  fillText();
  fireEvent.click(screen.getByRole("button", { name: en.submitLabel }));
  const group = screen.getByRole("radiogroup", { name: en.attendanceLabel });
  expect(group.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText("attendanceRequired")).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("an empty summary is reported on the summary field itself", () => {
  renderForm();
  fireEvent.click(screen.getByRole("radio", { name: en.attendanceAttended }));
  fireEvent.click(screen.getByRole("button", { name: en.submitLabel }));
  const summary = screen.getByRole("textbox", { name: en.summaryLabel });
  expect(summary.getAttribute("aria-invalid")).toBe("true");
  const describedBy = summary.getAttribute("aria-describedby")!;
  expect(document.getElementById(describedBy)?.textContent).toBe(en.requiredMessage);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("files are picked with a localized button, not the browser's English control", () => {
  renderForm();
  expect(screen.getByText("chooseFiles")).toBeTruthy();
  expect(screen.getByText("noFilesChosen")).toBeTruthy();
});

test("after a successful submit the next owed report is offered", async () => {
  renderForm();
  fireEvent.click(screen.getByRole("radio", { name: en.attendanceAbsent }));
  fillText();
  fireEvent.click(screen.getByRole("button", { name: en.submitLabel }));
  await waitFor(() => expect(screen.getByRole("link", { name: /nextReport/ }).getAttribute("href")).toBe(next.href));
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(init.body)).attendanceOutcome).toBe("STUDENT_ABSENT");
});

test("a returned report shows its fixed attendance as text, not as a choice", () => {
  renderForm({
    id: "r1", status: "REJECTED", attendanceOutcome: "ATTENDED", classRemark: "great", summary: "x", homework: "y",
    notes: "", operationalEvents: null, rejectionReason: "More detail", language: "en",
  });
  expect(screen.queryByRole("radio", { name: en.attendanceAttended })).toBeNull();
  expect(screen.getByText(en.attendanceAttended)).toBeTruthy();
});
