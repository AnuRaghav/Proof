// Dates are New York calendar days as "YYYY-MM-DD" strings.

// en-CA formats as YYYY-MM-DD, so dates compare as strings.
export const nyDate = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export const tomorrow = (now = new Date()) => addDays(nyDate(now), 1);

export const weekday = (date: string, style: "long" | "short" = "long") =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });
