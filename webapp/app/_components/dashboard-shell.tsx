"use client";

import { Fragment, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Link, usePathname } from "../../i18n/navigation";
import DeviceTimeZoneSync from "./device-timezone-sync";
import { useBadge } from "./notifications/badge-provider";
import LocaleSwitcher from "./locale-switcher";
import ThemeSwitch from "./theme-switch";
import SignOutButton from "./sign-out-button";
import Icon, { type IconName } from "./ui/icon";
import { localeDateTimeFormat } from "../../lib/schedules/display";
import { zoneLabel } from "../../lib/schedules/zone-label";

type NavItem = {
  key: string;
  icon: IconName;
  href: string;
  badgeKey?: "applications" | "reports" | "requests";
  badgeTone?: "secondary" | "tertiary";
  /** Other paths that belong to this destination (it stays highlighted there). */
  match?: string[];
  /** Shown in the quieter "More" group under the main destinations. */
  secondary?: boolean;
  /** Also a tab in the phone tab bar (teacher, audit T-020). */
  tab?: boolean;
};

/**
 * Notification bell (Session 3, slice C — owner decision 2026-10-24): rendered in
 * the shared shell header on EVERY page of every role. A5 (2026-10-28): the count is
 * the viewer's unread inbox items from the shared BadgeProvider in the root layout
 * (computed server-side, scoped to the viewer); the bell itself never fetches, so a
 * navigation makes no badge request. Clicking it opens the inbox (S-06), where items
 * are marked read per user. The streamed server count is read inside the bell's own
 * Suspense boundary, so the page never waits for it.
 */
function NotificationBell({ inboxHref }: { inboxHref: string }) {
  return (
    <Suspense fallback={<BellLink inboxHref={inboxHref} total={0} />}>
      <LiveBell inboxHref={inboxHref} />
    </Suspense>
  );
}

function LiveBell({ inboxHref }: { inboxHref: string }) {
  const { count } = useBadge();
  return <BellLink inboxHref={inboxHref} total={count} />;
}

function BellLink({ inboxHref, total }: { inboxHref: string; total: number }) {
  const t = useTranslations("appShell");
  return (
    <Link
      prefetch={false}
      href={inboxHref}
      aria-label={t("notificationBell", { count: total })}
      className="relative rounded-full p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
    >
      <Icon name={total > 0 ? "notifications" : "notifications_none"} size={22} />
      {total > 0 ? (
        <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-label-sm font-semibold text-on-error">
          {total > 99 ? "99+" : total}
        </span>
      ) : null}
    </Link>
  );
}

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  ADMIN: [
    { key: "dashboard", icon: "grid_view", href: "/admin" },
    { key: "trialManagement", icon: "event_available", href: "/admin/trials" },
    { key: "applications", icon: "mark_email_unread", href: "/admin/applications", badgeKey: "applications" },
    { key: "students", icon: "school", href: "/admin/students" },
    { key: "teachers", icon: "co_present", href: "/admin/teachers" },
    { key: "guardians", icon: "family_restroom", href: "/admin/guardians" },
    { key: "subjects", icon: "menu_book", href: "/admin/subjects" },
    { key: "assignments", icon: "hub", href: "/admin/assignments" },
    { key: "enrollments", icon: "how_to_reg", href: "/admin/enrollments" },
    { key: "sessions", icon: "video_camera_front", href: "/admin/sessions" },
    { key: "scheduleBoard", icon: "date_range", href: "/admin/schedule" },
    { key: "analytics", icon: "insights", href: "/admin/analytics" },
    { key: "reports", icon: "fact_check", href: "/admin/reports", badgeKey: "reports", badgeTone: "tertiary" },
    { key: "monthlyReports", icon: "calendar_month", href: "/admin/monthly-reports" },
    { key: "sessionRequests", icon: "report_problem", href: "/admin/session-requests", badgeKey: "requests", badgeTone: "secondary" },
    { key: "complaints", icon: "feedback", href: "/admin/complaints" },
    { key: "evaluations", icon: "reviews", href: "/admin/evaluations" },
    { key: "announcements", icon: "campaign", href: "/admin/announcements" },
    { key: "financials", icon: "receipt_long", href: "/admin/financials" },
    { key: "billing", icon: "toll", href: "/admin/billing" },
    { key: "invoices", icon: "request_quote", href: "/admin/invoices" },
    { key: "renewals", icon: "autorenew", href: "/admin/renewals" },
    { key: "paymentAudit", icon: "history", href: "/admin/payment-audit" },
    { key: "whatsapp", icon: "chat", href: "/admin/whatsapp" },
    { key: "payroll", icon: "payments", href: "/admin/payroll" },
    { key: "performance", icon: "insights", href: "/admin/performance" },
    { key: "accounts", icon: "manage_accounts", href: "/admin/users" },
    { key: "academySettings", icon: "tune", href: "/admin/settings" },
  ],
  SUPERVISOR: [
    { key: "dashboard", icon: "grid_view", href: "/supervisor" },
    { key: "applications", icon: "mark_email_unread", href: "/admin/applications", badgeKey: "applications" },
    { key: "trialManagement", icon: "event_available", href: "/admin/trials" },
    { key: "accounts", icon: "manage_accounts", href: "/admin/users" },
    { key: "students", icon: "school", href: "/admin/students" },
    { key: "teachers", icon: "co_present", href: "/admin/teachers" },
    { key: "guardians", icon: "family_restroom", href: "/admin/guardians" },
    { key: "subjects", icon: "menu_book", href: "/admin/subjects" },
    { key: "assignments", icon: "hub", href: "/admin/assignments" },
    { key: "enrollments", icon: "how_to_reg", href: "/admin/enrollments" },
    { key: "sessions", icon: "video_camera_front", href: "/admin/sessions" },
    { key: "scheduleBoard", icon: "date_range", href: "/admin/schedule" },
    { key: "analytics", icon: "insights", href: "/admin/analytics" },
    { key: "reports", icon: "fact_check", href: "/supervisor/reports", badgeKey: "reports", badgeTone: "tertiary" },
    { key: "monthlyReports", icon: "calendar_month", href: "/supervisor/monthly-reports" },
    { key: "sessionRequests", icon: "report_problem", href: "/supervisor/session-requests", badgeKey: "requests", badgeTone: "secondary" },
    { key: "complaints", icon: "feedback", href: "/admin/complaints" },
    { key: "evaluations", icon: "reviews", href: "/admin/evaluations" },
    { key: "announcements", icon: "campaign", href: "/admin/announcements" },
  ],
  // Teacher audit 2026-12-09, owner 2026-12-10: five destinations instead of nine equal links.
  TEACHER: [
    { key: "teacherHome", icon: "home", href: "/teacher", tab: true },
    { key: "mySchedule", icon: "calendar_month", href: "/teacher/sessions", match: ["/teacher/students", "/teacher/calendar"], tab: true },
    { key: "teacherReports", icon: "description", href: "/teacher/reports", match: ["/teacher/monthly-reports", "/teacher/attendance", "/teacher/indicators"], tab: true },
    { key: "myEarnings", icon: "payments", href: "/teacher/payroll", tab: true },
    { key: "announcements", icon: "campaign", href: "/announcements", secondary: true },
    { key: "contactAcademy", icon: "support_agent", href: "/complaints/new", secondary: true },
  ],
  GUARDIAN: [
    { key: "dashboard", icon: "dashboard", href: "/guardian" },
    { key: "freeTrial", icon: "event_available", href: "/guardian#free-trial" },
    { key: "familySchedule", icon: "calendar_month", href: "/guardian/sessions" },
    { key: "calendar", icon: "date_range", href: "/guardian/calendar" },
    { key: "attendance", icon: "event_available", href: "/guardian/attendance" },
    { key: "guardianReports", icon: "menu_book", href: "/guardian/reports" },
    { key: "invoices", icon: "request_quote", href: "/guardian/invoices" },
    { key: "announcements", icon: "campaign", href: "/announcements" },
    { key: "fileComplaint", icon: "feedback", href: "/complaints/new" },
  ],
  STUDENT: [
    { key: "dashboard", icon: "dashboard", href: "/student" },
    { key: "freeTrial", icon: "event_available", href: "/student#free-trial" },
    { key: "mySessions", icon: "calendar_month", href: "/student/sessions" },
    { key: "calendar", icon: "date_range", href: "/student/calendar" },
    { key: "sessionReports", icon: "description", href: "/student/reports" },
    { key: "attendance", icon: "event_available", href: "/student/attendance" },
    { key: "monthlyReports", icon: "calendar_month", href: "/student/monthly-reports" },
    { key: "invoices", icon: "request_quote", href: "/student/invoices" },
    { key: "announcements", icon: "campaign", href: "/announcements" },
    { key: "fileComplaint", icon: "feedback", href: "/complaints/new" },
  ],
};

/** A role home ("/admin", "/teacher", …) is active only on itself; any other item also on its sub-pages and `match` paths. */
export function isActive(pathname: string, href: string, match: string[] = []) {
  if (pathname === href) return true;
  if (match.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return true;
  const isRoleHome = href.split("/").filter(Boolean).length === 1;
  return !isRoleHome && pathname.startsWith(`${href}/`);
}

function SidebarNav({
  items,
  badges,
  onNavigate,
}: {
  items: NavItem[];
  badges?: Partial<Record<"applications" | "reports" | "requests", number>>;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslations("appShell");

  return (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2" aria-label={t("primaryNav")}>
      {items.map((item, index) => {
        const active = isActive(pathname, item.href, item.match);
        const groupStart = item.secondary && !items[index - 1]?.secondary;
        const badgeValue = item.badgeKey ? badges?.[item.badgeKey] : undefined;
        const badgeClasses =
          item.badgeTone === "tertiary"
            ? "bg-tertiary-container text-on-tertiary-container"
            : "bg-secondary text-on-secondary";
        return (
          <Fragment key={`${item.key}-${item.href}`}>
          {groupStart ? (
            <span className="mt-4 px-3 pb-1 text-label-sm font-semibold uppercase tracking-wider text-on-primary/70">{t("moreGroup")}</span>
          ) : null}
          <Link
            prefetch={false}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={`sidebar-link ${active ? "sidebar-link--active" : ""}`}
          >
            <span className="flex items-center gap-2">
              <Icon name={item.icon} size={20} />
              <span className="text-body-md">{t(`nav.${item.key}`)}</span>
            </span>
            {typeof badgeValue === "number" && badgeValue > 0 ? (
              <span className={`rounded-full px-1.5 py-0.5 text-label-sm ${badgeClasses}`}>{badgeValue}</span>
            ) : null}
          </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}

/**
 * Phone tab bar (teacher audit T-020, owner 2026-12-10): the main destinations within thumb
 * reach, plus "More" opening the full menu. Hidden on desktop, where the sidebar shows them.
 */
function TabBar({ items, onMore, moreOpen }: { items: NavItem[]; onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("appShell");
  const tabClass = "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-label-sm transition-colors";
  return (
    <nav
      aria-label={t("tabBar")}
      className="fixed inset-x-0 bottom-0 z-40 grid border-t border-outline-variant bg-surface-container-lowest/95 px-1 pt-1 backdrop-blur-xl lg:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))`, paddingBottom: "max(0.25rem, env(safe-area-inset-bottom, 0px))" }}
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href, item.match);
        return (
          <Link
            prefetch={false}
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`${tabClass} ${active ? "font-semibold text-secondary" : "text-on-surface-variant hover:text-on-surface"}`}
          >
            <Icon name={item.icon} size={22} />
            <span className="max-w-full truncate">{t(`nav.${item.key}`)}</span>
          </Link>
        );
      })}
      <button type="button" onClick={onMore} aria-expanded={moreOpen} className={`${tabClass} text-on-surface-variant hover:text-on-surface`}>
        <Icon name="menu" size={22} />
        <span>{t("moreMenu")}</span>
      </button>
    </nav>
  );
}

function ShellClock({ timezone }: { timezone?: string }) {
  const locale = useLocale();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    if (!timezone) return;
    const update = () => setNow(new Date());
    const raf = requestAnimationFrame(update);
    const timer = setInterval(update, 30_000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, [timezone]);

  if (!timezone || !now) return null;

  const time = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(now);

  return (
    <div className="hidden items-center gap-1.5 rounded-lg bg-surface-container-low px-2 py-1.5 xl:flex">
      <Icon name={"schedule"} size={16} className="text-secondary" />
      <span className="text-label-sm text-on-surface-variant">
        <bdi>{zoneLabel(timezone, locale, now)}</bdi>
      </span>
      <span className="text-label-md font-semibold text-on-surface">{time}</span>
    </div>
  );
}

function UserMenu({ userName, roleLabel }: { userName: string; roleLabel: string }) {
  const t = useTranslations("appShell");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const initials = userName.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full bg-surface-container-low/50 p-1 ps-2 transition-colors hover:bg-surface-container"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-on-primary">
          {initials}
        </span>
        <span className="hidden flex-col text-start md:flex">
          <span className="text-body-sm font-semibold leading-tight text-on-surface">{userName}</span>
          <span className="text-label-sm leading-tight text-secondary">{roleLabel}</span>
        </span>
        <Icon name={open ? "expand_less" : "expand_more"} size={18} className="text-on-surface-variant" />
      </button>
      {open ? (
        <div
          role="menu"
          className="z-card-raised absolute end-0 top-[calc(100%+0.5rem)] flex w-56 flex-col gap-1 p-2"
        >
          <div className="flex flex-col border-b border-outline-variant px-2 pb-2">
            <span className="text-body-sm font-semibold text-on-surface">{userName}</span>
            <span className="text-label-sm text-on-surface-variant">{roleLabel}</span>
          </div>
          <Link href="/account" prefetch={false} className="btn btn-soft w-full">{t("account")}</Link>
          <SignOutButton className="btn btn-ghost-danger w-full" />
          <span className="sr-only">{t("userMenu")}</span>
        </div>
      ) : null}
    </div>
  );
}

export default function DashboardShell({
  role,
  userName,
  timezone,
  navBadges,
  hideNavKeys,
  children,
}: {
  role: string;
  userName: string;
  timezone?: string;
  navBadges?: Partial<Record<"applications" | "reports" | "requests", number>>;
  /** Per-page server-side nav filtering — e.g. a STUDENT with a guardian hides "invoices" (CONTEXT §12 finance wall). */
  hideNavKeys?: string[];
  children: ReactNode;
}) {
  const t = useTranslations("appShell");
  const tDashboard = useTranslations("dashboard");
  const tBrand = useTranslations("brand");
  const tCommon = useTranslations("common");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  const navItems = (NAV_BY_ROLE[role] ?? NAV_BY_ROLE.STUDENT).filter(
    (item) => !hideNavKeys?.includes(item.key),
  );
  const tabItems = navItems.filter((item) => item.tab);
  // A teacher has one role, so the "active scope" block says nothing to her (audit T-021).
  const showScope = role !== "TEACHER";
  const roleLabel = role === "ADMIN" ? tDashboard("roles.SUPERADMIN") : tDashboard(`roles.${role}`);
  const brandInitial = tBrand("name").trim().slice(0, 1).toUpperCase();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    drawerRef.current?.focus();
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const brandChip = (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-dashed border-on-primary-container/60 bg-on-primary/5 text-base font-bold text-on-primary">
      {brandInitial}
    </span>
  );

  const brandBar = (onClose?: () => void) => (
    <div className="flex h-16 shrink-0 items-center justify-between bg-primary px-4">
      <span className="flex items-center gap-2">
        {brandChip}
        <span className="flex flex-col">
          <span className="text-headline-sm font-semibold leading-tight tracking-tight text-on-primary">
            {tBrand("name")}
          </span>
          <span className="text-label-sm uppercase tracking-wider text-on-primary-container">{t("portal")}</span>
        </span>
      </span>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-on-primary transition-colors hover:bg-on-primary/10"
        >
          <Icon name={"close"} size={20} />
          <span className="sr-only">{t("closeMenu")}</span>
        </button>
      ) : (
        <LocaleSwitcher className="inline-flex min-h-9 items-center rounded-lg border border-on-primary/50 px-2.5 text-label-md font-semibold text-on-primary transition-colors hover:bg-on-primary/10" />
      )}
    </div>
  );

  const scopeChip = (
    <div className="bg-primary/40 p-2">
      <div className="flex items-center justify-between rounded-lg bg-surface-container-lowest/10 p-2">
        <span className="flex items-center gap-1">
          <Icon name={"verified_user"} size={16} className="text-secondary-container" />
          <span className="flex flex-col">
            <span className="text-label-sm uppercase leading-none text-on-primary/80">
              {t("activeScope")}
            </span>
            <span className="text-title-md leading-tight text-on-primary">{roleLabel}</span>
          </span>
        </span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <a href="#main-content" className="skip-link">
        {tCommon("skipToContent")}
      </a>
      <DeviceTimeZoneSync />

      {/* Desktop sidebar */}
      <aside className="app-nav fixed inset-y-0 start-0 z-50 hidden w-72 flex-col overflow-y-auto bg-primary-container text-on-primary shadow-[0_1px_8px_rgba(0,0,0,0.04)] lg:flex">
        {brandBar()}
        {showScope ? scopeChip : null}
        <SidebarNav items={navItems} badges={navBadges} />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-primary/45"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("primaryNav")}
            tabIndex={-1}
            className="app-nav absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-primary-container text-on-primary shadow-[var(--elev-3)] outline-none"
          >
            {brandBar(() => setDrawerOpen(false))}
            {showScope ? scopeChip : null}
            <SidebarNav items={navItems} badges={navBadges} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="lg:ps-72">
        <header className="fixed top-0 inset-x-0 z-40 flex h-16 items-center justify-between gap-3 bg-surface-container-lowest/90 px-4 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl lg:inset-x-auto lg:start-72 lg:end-0 lg:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              aria-controls="app-drawer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface lg:hidden"
            >
              <Icon name={"menu"} size={20} />
              <span className="sr-only">{t("openMenu")}</span>
            </button>
            <div className="lg:hidden">
              <LocaleSwitcher className="inline-flex min-h-11 items-center rounded-lg border border-outline-variant px-3 text-label-md font-semibold text-on-surface-variant transition-colors hover:text-on-surface" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeSwitch />
            <ShellClock timezone={timezone} />
            <NotificationBell inboxHref="/notifications" />
            <UserMenu userName={userName} roleLabel={roleLabel} />
          </div>
        </header>
        <main id="main-content" className={`relative min-h-screen bg-surface pt-16 ${tabItems.length ? "pb-20 lg:pb-0" : ""}`}>
          <div className="mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-6 p-4 lg:p-6 [&>*]:min-w-0">{children}</div>
        </main>
        {tabItems.length ? <TabBar items={tabItems} onMore={() => setDrawerOpen(true)} moreOpen={drawerOpen} /> : null}
      </div>
    </div>
  );
}
