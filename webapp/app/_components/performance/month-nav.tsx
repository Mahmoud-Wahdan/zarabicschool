import { Link } from "../../../i18n/navigation";

const navClass = "inline-flex min-h-11 items-center rounded-lg border border-outline-variant px-3 text-label-md";

/**
 * Previous / next month links (`?month=YYYY-MM`). With `max`, "next" stops at that month
 * instead of opening an empty future month (teacher audit T-097).
 */
export default function MonthNav({ month, basePath, labels, max }: { month: string; basePath: string; labels: { previous: string; next: string; nav: string }; max?: string }) {
  const shift = (delta: number) => {
    const [year, value] = month.split("-").map(Number);
    const index = year * 12 + (value - 1) + delta;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  };
  const next = shift(1);
  return (
    <nav className="flex flex-wrap gap-2" aria-label={labels.nav}>
      <Link href={{ pathname: basePath, query: { month: shift(-1) } }} className={navClass}>{labels.previous}</Link>
      {max && next > max ? (
        <span aria-disabled="true" className={`${navClass} cursor-not-allowed opacity-50`}>{labels.next}</span>
      ) : (
        <Link href={{ pathname: basePath, query: { month: next } }} className={navClass}>{labels.next}</Link>
      )}
    </nav>
  );
}
