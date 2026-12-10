"use client";

import { useRouter } from "../../../i18n/navigation";
import Icon from "./icon";

/**
 * "Back" that returns to wherever the teacher came from (home, schedule, reports), falling
 * back to `fallback` when the page was opened directly (teacher audit T-061, T-118).
 */
export default function BackLink({ fallback, label, rtl }: { fallback: string; label: string; rtl: boolean }) {
  const router = useRouter();
  return (
    <a
      href={fallback}
      onClick={(event) => {
        if (window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      className="inline-flex min-h-11 w-fit items-center gap-1 rounded-lg pe-3 text-label-md font-semibold text-on-surface-variant hover:text-on-surface"
    >
      <Icon name={rtl ? "chevron_right" : "chevron_left"} size={20} />
      {label}
    </a>
  );
}
