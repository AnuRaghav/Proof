import { getStore } from "@netlify/blobs";
import { shop } from "./shop.mts";
import { events, schools, subway, weather } from "./signals.mts";

export type Sheet = { date: string; lines: string[] };

const store = () => getStore({ name: "bake-sheets", consistency: "strong" });

export const saveSheet = (sheet: Sheet) => store().setJSON("latest", sheet);

export async function currentSheet(): Promise<Sheet | null> {
  const sheet: Sheet | null = await store().get("latest", { type: "json" });
  return sheet && isFresh(sheet) ? sheet : null;
}

// en-CA formats as YYYY-MM-DD, so dates compare as strings.
const nyDate = (now: Date) => now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export const isFresh = (sheet: Sheet, now = new Date()) => sheet.date >= nyDate(now);

export function tomorrow(now = new Date()) {
  const day = new Date(nyDate(now));
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

const MAX_PER_SIGNAL = 3; // Twilio rejects replies over 1,600 characters.

export async function buildSheet(
  date: string,
  signals: Record<string, (date: string) => Promise<string[]>> = { weather, events, subway, schools },
): Promise<Sheet> {
  const names = Object.keys(signals);
  const results = await Promise.allSettled(names.map((name) => signals[name](date)));
  if (results.every((r) => r.status === "rejected"))
    throw new AggregateError(results.map((r) => (r as PromiseRejectedResult).reason), "Every signal failed");

  const lines = results.flatMap((result, i) => {
    if (result.status === "rejected") {
      console.error(`${names[i]} failed:`, result.reason);
      return [`Could not check ${names[i]}`];
    }
    const extra = result.value.length - MAX_PER_SIGNAL;
    return [
      ...result.value.slice(0, MAX_PER_SIGNAL),
      ...(extra > 0 ? [`${extra} more from ${names[i]}`] : []),
    ];
  });
  return { date, lines };
}

// shortcut: lists signals only, add a bake percentage once there is sales history to compare against
export const sheetText = (sheet: Sheet | null) =>
  sheet
    ? [`${shop.name}, ${sheet.date}`, ...sheet.lines, "No sales history yet, so no bake amount."].join("\n")
    : "No current bake sheet. The nightly run has not finished or it failed.";
