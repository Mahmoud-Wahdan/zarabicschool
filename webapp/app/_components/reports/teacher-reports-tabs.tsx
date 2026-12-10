import { Link } from "../../../i18n/navigation";
import Icon, { type IconName } from "../ui/icon";

export type TeacherReportsTab = "toWrite" | "monthly" | "history" | "indicators";

const TABS: { key: TeacherReportsTab; href: string; icon: IconName }[] = [
  { key: "toWrite", href: "/teacher/reports", icon: "edit_note" },
  { key: "monthly", href: "/teacher/monthly-reports", icon: "calendar_month" },
  { key: "history", href: "/teacher/attendance", icon: "history" },
  { key: "indicators", href: "/teacher/indicators", icon: "insights" },
];

/**
 * The Reports section's tabs (teacher audit 2026-12-09, owner 2026-12-10): reports to write,
 * monthly reports, class history and indicators, which used to be four separate menu entries.
 * Each tab keeps its own address. `t` is the `teacherReportsHub` translator.
 */
export default function TeacherReportsTabs({ active, t }: { active: TeacherReportsTab; t: (key: string) => string }) {
  return (
    <nav aria-label={t("navLabel")}>
      {/* Four equal tabs on a phone (icon over label), a compact row from sm up. */}
      <ul className="grid grid-cols-4 gap-1 rounded-xl bg-surface-container-low p-1 sm:inline-flex">
        {TABS.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.key === active ? "page" : undefined}
              className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-label-sm sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-4 sm:text-label-md ${
                tab.key === active ? "bg-surface-container-lowest font-semibold text-primary shadow-sm" : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Icon name={tab.icon} size={18} />
              {t(`tabs.${tab.key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
