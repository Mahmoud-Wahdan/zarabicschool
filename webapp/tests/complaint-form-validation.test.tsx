/** @jest-environment jsdom */
/**
 * Complaint form validation (teacher audit T-116, 2026-12-10): missing fields are named in the
 * app's own language next to each field — never the browser's English bubble — and nothing is sent.
 */
import { fireEvent, render, screen } from "@testing-library/react";

import ComplaintForm from "../app/_components/complaints/complaint-form";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("../app/_components/ui/use-api-error", () => ({ useApiError: () => () => "error" }));

test("an empty submit marks each missing field with our own message and sends nothing", () => {
  const fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
  render(<ComplaintForm sessions={[{ id: "s1", label: "Quran · 9 Dec" }]} />);

  fireEvent.click(screen.getByRole("button", { name: "submit" }));

  expect(screen.getAllByText("requiredChoice")).toHaveLength(3);
  expect(screen.getAllByText("requiredText")).toHaveLength(2);
  const session = screen.getByRole("combobox", { name: /sessionLabel/ });
  expect(session.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(session);
  expect(fetchMock).not.toHaveBeenCalled();
});
