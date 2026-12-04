"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { STAT_RANGE_LABELS, type StatRange } from "@/lib/types/stat-range";
import { cn } from "@/lib/utils";

// "this_year" (calendar year-to-date, "This year") sits alongside
// "year" (rolling last 365 days, "Last year"). The full this_week /
// this_month variants exist in STAT_RANGES too but aren't surfaced
// here to keep the control compact; add them if the calendar set is
// wanted everywhere.
const VISIBLE: StatRange[] = ["week", "month", "this_year", "year", "all_time"];

export function StatRangePicker({ active }: { active: StatRange }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function makeHref(range: StatRange) {
    const params = new URLSearchParams(searchParams.toString());
    // Always set the range param explicitly (including all_time)
    // so the link works against the page's current default. We
    // used to delete the param on all_time when "all_time" was
    // the default; the page now defaults to "year", so deleting
    // would land on year instead. Explicit is correct here.
    params.set("range", range);
    const qs = params.toString();
    return `${pathname}${qs ? `?${qs}` : ""}`;
  }

  return (
    <div
      role="tablist"
      aria-label="Time range"
      className="border-border/60 bg-muted/40 inline-flex flex-wrap items-center gap-y-1 rounded-lg border p-1"
    >
      {VISIBLE.map((range) => {
        const isActive = active === range;
        return (
          <Link
            key={range}
            href={makeHref(range)}
            role="tab"
            aria-selected={isActive}
            className={cn(
              "h-7 rounded-md px-3 text-xs font-medium transition-colors",
              "flex items-center justify-center",
              isActive
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {STAT_RANGE_LABELS[range]}
          </Link>
        );
      })}
    </div>
  );
}
