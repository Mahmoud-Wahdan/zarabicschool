"use client";

import { useLocale, useTranslations } from "next-intl";

import { Link, usePathname } from "../../i18n/navigation";
import { routing, type AppLocale } from "../../i18n/routing";

const DEFAULT_CLASS = "rounded-xl border border-outline-variant px-3 py-1.5 text-sm font-semibold text-primary transition hover:border-[var(--emerald)] hover:text-[var(--emerald)]";

/** A passed `className` replaces the default look, so a colour set for a dark header is never overridden (teacher audit T-023). */
export default function LocaleSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("common");
  const nextLocale = (locale === "ar" ? "en" : "ar") as AppLocale;

  return (
    <Link
      href={pathname}
      locale={nextLocale}
      className={className || DEFAULT_CLASS}
      hrefLang={nextLocale}
      lang={nextLocale}
    >
      {t("langSwitch")}
    </Link>
  );
}

export { routing };
