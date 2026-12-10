import { getLocale } from "next-intl/server";

import { redirect } from "../../../../i18n/navigation";

/**
 * The weekly calendar became the Week tab of My Schedule (teacher audit 2026-12-09, owner
 * 2026-12-10). Old links and bookmarks keep working and land on the same week.
 */
export default async function TeacherCalendarPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const [locale, { week }] = await Promise.all([getLocale(), searchParams]);
  redirect({ href: { pathname: "/teacher/sessions", query: week ? { tab: "week", week } : { tab: "week" } }, locale });
}
