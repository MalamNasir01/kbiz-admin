export type PeriodKind = "today" | "week" | "month" | "year" | "day" | "dates";

/** `from` and `to` are whole days (YYYY-MM-DD), both included. Only "day" and "dates" use them. */
export interface Period {
  kind: PeriodKind;
  from: string;
  to: string;
}

/** Today in the shop, whatever time zone the computer is set to. */
export function shopToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
}

export function moveDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export function startPeriod(kind: PeriodKind, today = shopToday()): Period {
  return { kind, from: kind === "dates" ? moveDay(today, -6) : today, to: today };
}

export function periodQuery(p: Period): { range: string; from?: string; to?: string } {
  if (p.kind === "day") return { range: "custom", from: p.from, to: p.from };
  if (p.kind === "dates") return { range: "custom", from: p.from, to: p.to };
  return { range: p.kind };
}

export function dayWords(day: string, weekday = true): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-NG", {
    timeZone: "UTC",
    weekday: weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function periodWords(p: Period): string {
  switch (p.kind) {
    case "today":
      return "Today";
    case "week":
      return "This week";
    case "month":
      return "This month";
    case "year":
      return "This year";
    case "day":
      return dayWords(p.from);
    case "dates":
      return `${dayWords(p.from, false)} to ${dayWords(p.to, false)}`;
  }
}

/** The stretch of time just before, which the dashboard compares with. */
export function beforeWords(p: Period): string {
  switch (p.kind) {
    case "today":
      return "yesterday";
    case "day":
      return "the day before";
    default:
      return "in the same number of days before";
  }
}
