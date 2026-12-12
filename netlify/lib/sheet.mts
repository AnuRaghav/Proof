import { getStore } from "@netlify/blobs";
import { nyDate } from "./dates.mts";
import { events, schools, subway, weather, type Weather } from "./signals.mts";

// null means that check failed tonight.
export type Sheet = {
  date: string;
  checkedAt: string;
  weather: Weather | null;
  events: string[] | null;
  subway: string[] | null;
  schools: string[] | null;
};

const store = () => getStore({ name: "bake-sheets", consistency: "strong" });

export async function saveSheet(sheet: Sheet) {
  await store().setJSON(`sheets/${sheet.date}`, sheet);
  await store().setJSON("latest", sheet);
}

export async function currentSheet(): Promise<Sheet | null> {
  const sheet: Sheet | null = await store().get("latest", { type: "json" });
  return sheet && isFresh(sheet) && "checkedAt" in sheet ? sheet : null;
}

export async function pastSheets(limit = 14): Promise<Sheet[]> {
  const { blobs } = await store().list({ prefix: "sheets/" });
  const keys = blobs.map((b) => b.key).sort().reverse().slice(0, limit);
  return (await Promise.all(keys.map((key) => store().get(key, { type: "json" })))).filter(Boolean);
}

export const isFresh = (sheet: { date: string }, now = new Date()) => sheet.date >= nyDate(now);

export async function buildSheet(
  date: string,
  fetchers = { weather, events, subway, schools },
): Promise<Sheet> {
  const names = Object.keys(fetchers) as (keyof typeof fetchers)[];
  const results = await Promise.allSettled(names.map((name) => fetchers[name](date)));
  if (results.every((r) => r.status === "rejected"))
    throw new AggregateError(results.map((r) => (r as PromiseRejectedResult).reason), "Every signal failed");

  const sheet: Record<string, unknown> = { date, checkedAt: new Date().toISOString() };
  results.forEach((result, i) => {
    if (result.status === "rejected") console.error(`${names[i]} failed:`, result.reason);
    sheet[names[i]] = result.status === "fulfilled" ? result.value : null;
  });
  return sheet as Sheet;
}
