
"use client";
import { authPagePath } from "../../../lib/auth/callback-url";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import Icon from "../../_components/ui/icon";

type FieldErrors = Record<string, string[]>;

type SessionResponse = {
  user?: {
    role?: string | null;
    mustChangePassword?: boolean;
  } | null;
  error?: string;
};

export default function LoginForm({
  callbackPath = null,
}: {
  callbackPath?: string | null;
}) {
  const locale = useLocale();
  const t = useTranslations("login");

  const [fieldErrors, setFieldErrors] =
    useState<FieldErrors>({});

  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [passwordVisible, setPasswordVisible] =
    useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending) return;

    setFormError("");
    setFieldErrors({});
    setPending(true);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const { loginSchema } = await import(
        "../../../lib/validation/auth"
      );

      const parsed = loginSchema.safeParse({
        username: formData.get("username"),
        password: formData.get("password"),
      });

      if (!parsed.success) {
        const errors =
          parsed.error.flatten().fieldErrors as FieldErrors;

        setFieldErrors(errors);
        setPending(false);

        const field = form.elements.namedItem(
          Object.keys(errors)[0],
        );

        if (field instanceof HTMLInputElement) {
          field.focus();
        }

        return;
      }

      const { signIn } = await import("next-auth/react");

      const result = await signIn("credentials", {
        redirect: false,
        username: parsed.data.username,
        password: parsed.data.password,
        rememberMe: formData.get("rememberMe") === "on" ? "true" : "false",
      });

      if (!result || result.error || !result.ok) {
        setFormError(t("invalidCredentials"));
        setPending(false);
        return;
      }

      const response = await fetch("/api/auth/session", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const session: SessionResponse = response.ok
        ? await response.json()
        : {};

      const role = session.user?.role;

      if (!response.ok || !role) {
        setFormError(t("connectionError"));
        setPending(false);
        return;
      }

      if (
        callbackPath &&
        !session.user?.mustChangePassword
      ) {
        window.location.assign(callbackPath);
        return;
      }

      const destination = session.user?.mustChangePassword
        ? authPagePath(locale, "change-password", callbackPath)
        : `/${locale}/${role.toLowerCase()}`;

      window.location.replace(destination);
    } catch {
      setFormError(t("connectionError"));
      setPending(false);
    }
  }

  return (
    <form
      method="post"
      onSubmit={handleSubmit}
      className="space-y-5"
      noValidate
    >
      <div>
        <label
          htmlFor="username"
          className="mb-1.5 block text-sm font-semibold text-title-md text-primary"
        >
          {t("username")}
        </label>

        <div className="relative flex items-center">
          <Icon
            name={"person"}
            size={20}
            className="pointer-events-none absolute end-3 text-on-surface-variant"
          />

          <input
            id="username"
            name="username"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            dir="ltr"
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={
              fieldErrors.username
                ? "username-error"
                : undefined
            }
            style={{ paddingInline: "3rem" }}
            className="z-input rounded-lg bg-surface-container-low py-2.5 px-10 transition-all duration-200 placeholder:text-outline focus:bg-surface-container-lowest focus:shadow-md"
          />
        </div>

        {fieldErrors.username && (
          <p
            id="username-error"
            role="alert"
            className="mt-1 text-body-sm text-error"
          >
            {t("usernameError")}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1.5 block text-sm font-semibold text-title-md text-primary"
        >
          {t("password")}
        </label>

        <div className="relative flex items-center">
          <Icon
            name={"lock"}
            size={20}
            className="pointer-events-none absolute end-3 text-on-surface-variant"
          />

          <input
            id="password"
            name="password"
            type={passwordVisible ? "text" : "password"}
            required
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            dir="ltr"
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password
                ? "password-error"
                : undefined
            }
            style={{ paddingInline: "3rem" }}
            className="z-input rounded-lg bg-surface-container-low py-2.5 pe-10 ps-10 transition-all duration-200 placeholder:text-outline focus:bg-surface-container-lowest focus:shadow-md"
          />

          <button
            type="button"
            aria-label={t("togglePassword")}
            aria-pressed={passwordVisible}
            onClick={() =>
              setPasswordVisible((value) => !value)
            }
            className="absolute start-1 flex size-10 items-center justify-center text-on-surface-variant transition-colors hover:text-primary"
          >
            <Icon
              name={
                passwordVisible
                  ? "visibility_off"
                  : "visibility"
              }
              size={20}
            />
          </button>
        </div>

        {fieldErrors.password && (
          <p
            id="password-error"
            role="alert"
            className="mt-1 text-body-sm text-error"
          >
            {t("passwordError")}
          </p>
        )}
      </div>

      <label
        htmlFor="rememberMe"
        className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-body-sm font-medium text-on-surface"
      >
        <input
          id="rememberMe"
          name="rememberMe"
          type="checkbox"
          className="size-4 shrink-0 accent-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
        />
        <span>{t("rememberMe")}</span>
      </label>

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg bg-error-container p-3.5"
        >
          <Icon
            name={"error"}
            size={20}
            className="mt-0.5 shrink-0 text-error"
          />

          <div className="flex-1">
            <p className="text-body-sm font-semibold text-on-error-container">
              {t("errorTitle")}
            </p>

            <p className="mt-0.5 text-body-sm text-on-error-container opacity-90">
              {formError}
            </p>
          </div>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-3 text-title-md font-semibold text-on-secondary shadow-sm transition-all duration-150 hover:bg-on-secondary-container active:scale-[0.99] disabled:opacity-60"
      >
        {pending ? (
          <Icon
            name={"progress_activity"}
            size={20}
            className="animate-spin"
          />
        ) : null}

        <span>
          {pending ? t("submitting") : t("submit")}
        </span>
      </button>
    </form>
  );
}
