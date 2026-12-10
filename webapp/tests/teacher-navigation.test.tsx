/** @jest-environment jsdom */
/**
 * Teacher navigation (teacher audit 2026-12-09, owner 2026-12-10): Home · My schedule · Reports ·
 * My earnings, then a quieter "More" group (announcements, contact the academy); the same four
 * destinations as a phone tab bar with "More"; a destination stays highlighted on its sub-pages.
 */
import { render, screen, within } from "@testing-library/react";

import DashboardShell, { isActive } from "../app/_components/dashboard-shell";

let pathname = "/teacher/attendance";
jest.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
  useLocale: () => "en",
}));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children, prefetch, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) => {
    void prefetch;
    return <a href={href} {...props}>{children}</a>;
  },
  usePathname: () => pathname,
}));
jest.mock("../app/_components/notifications/badge-provider", () => ({ useBadge: () => ({ count: 0 }) }));
jest.mock("../app/_components/device-timezone-sync", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/theme-switch", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/sign-out-button", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/locale-switcher", () => ({ __esModule: true, default: () => null }));

describe("isActive", () => {
  test("a destination is active on its own path, its sub-pages and its match paths", () => {
    expect(isActive("/teacher/reports", "/teacher/reports", ["/teacher/attendance"])).toBe(true);
    expect(isActive("/teacher/attendance", "/teacher/reports", ["/teacher/attendance"])).toBe(true);
    expect(isActive("/teacher/students/1/sessions", "/teacher/sessions", ["/teacher/students"])).toBe(true);
    expect(isActive("/teacher/payroll", "/teacher", [])).toBe(false);
  });
});

describe("Teacher shell", () => {
  test("four main destinations, a More group, and a phone tab bar", () => {
    pathname = "/teacher/attendance";
    render(<DashboardShell role="TEACHER" userName="Fatma"><p>page</p></DashboardShell>);

    const sidebar = screen.getAllByRole("navigation", { name: "appShell.primaryNav" })[0];
    const labels = within(sidebar).getAllByRole("link").map((link) => link.textContent);
    expect(labels).toEqual([
      "appShell.nav.teacherHome",
      "appShell.nav.mySchedule",
      "appShell.nav.teacherReports",
      "appShell.nav.myEarnings",
      "appShell.nav.announcements",
      "appShell.nav.contactAcademy",
    ]);
    expect(within(sidebar).getByText("appShell.moreGroup")).toBeTruthy();
    expect(within(sidebar).getByRole("link", { name: "appShell.nav.teacherReports" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByText("appShell.activeScope")).toBeNull();

    const tabs = screen.getByRole("navigation", { name: "appShell.tabBar" });
    expect(within(tabs).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/teacher", "/teacher/sessions", "/teacher/reports", "/teacher/payroll",
    ]);
    expect(within(tabs).getByRole("button", { name: /appShell\.moreMenu/ })).toBeTruthy();
  });

  test("other roles keep their navigation and get no tab bar", () => {
    pathname = "/student";
    render(<DashboardShell role="STUDENT" userName="Omar"><p>page</p></DashboardShell>);
    expect(screen.queryByRole("navigation", { name: "appShell.tabBar" })).toBeNull();
  });
});
