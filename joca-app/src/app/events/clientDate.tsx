"use client";

import { parseLocalDate } from "@/lib/utils";

export function ClientDate({ date }: { date: string }) {
  if (!date) return <span>N/A</span>;

  // Local midnight — prevents UTC offset from shifting the displayed day.
  const localDate = parseLocalDate(date);

  // A fixed locale: the server and the browser each have their own default, and
  // any difference between them is a hydration error.
  return (
    <span>
      {localDate.toLocaleDateString("en-CA", { dateStyle: "medium" })}
    </span>
  );
}
