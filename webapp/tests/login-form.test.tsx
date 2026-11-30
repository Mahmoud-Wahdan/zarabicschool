/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LoginForm from "../app/[locale]/login/login-form";

let mockLocale = "en";
const mockSignIn = jest.fn();

jest.mock("next-intl", () => ({
  useLocale: () => mockLocale,
  useTranslations: () => (key: string) =>
    key === "rememberMe"
      ? mockLocale === "ar"
        ? "تذكرني"
        : "Remember me"
      : key,
}));

jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => mockSignIn(...args) }));

beforeEach(() => {
  mockLocale = "en";
  mockSignIn.mockReset().mockResolvedValue({ ok: false, error: "CredentialsSignin" });
});

test.each([
  ["en", "Remember me"],
  ["ar", "تذكرني"],
])("%s login shows an unchecked Remember Me checkbox with its localized label", (locale, label) => {
  mockLocale = locale;
  render(<LoginForm />);

  const checkbox = screen.getByRole("checkbox", { name: label }) as HTMLInputElement;
  expect(checkbox.checked).toBe(false);
});

test.each([
  ["unchecked", false, "false"],
  ["checked", true, "true"],
])("forwards the %s Remember Me choice to credentials sign-in", async (_state, checked, expected) => {
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("username"), { target: { value: "teacher" } });
  fireEvent.change(screen.getByLabelText("password"), { target: { value: "valid-password" } });

  const checkbox = screen.getByRole("checkbox", { name: "Remember me" }) as HTMLInputElement;
  if (checked) fireEvent.click(checkbox);
  fireEvent.submit(checkbox.closest("form")!);

  await waitFor(() => {
    expect(mockSignIn).toHaveBeenCalledWith("credentials", {
      redirect: false,
      username: "teacher",
      password: "valid-password",
      rememberMe: expected,
    });
  }, { timeout: 5000 });
});
