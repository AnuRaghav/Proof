import { addDays, nyDate, weekday } from "./dates.mts";
import { catalog, firstHour, sales } from "./register.mts";
import type { Sheet } from "./sheet.mts";

export type Kind = "weather" | "events" | "subway" | "schools";
export type Effect = { kind: Kind; label: string; pct: number };

// shortcut: fixed starting estimates, learn each shop's own effects once there are ~8 weeks of sales beside saved signals
export function effects(sheet: Sheet | null): Effect[] {
  if (!sheet) return [];
  const list: Effect[] = [];
  const w = sheet.weather;
  if (w && w.rainPct >= 60) list.push({ kind: "weather", label: `Rain likely, ${w.rainPct}%`, pct: -8 });
  else if (w && w.rainPct >= 30) list.push({ kind: "weather", label: `Chance of rain, ${w.rainPct}%`, pct: -3 });
  if (w && w.highF >= 88) list.push({ kind: "weather", label: `Hot, high ${w.highF}°F`, pct: -5 });
  if (w && w.highF <= 28) list.push({ kind: "weather", label: `Cold, high ${w.highF}°F`, pct: -4 });
  for (const name of (sheet.events ?? []).slice(0, 2)) list.push({ kind: "events", label: name, pct: 5 });
  if (sheet.subway?.length) list.push({ kind: "subway", label: "Subway changes at your station", pct: -4 });
  if (sheet.schools?.length) list.push({ kind: "schools", label: sheet.schools[0], pct: 4 });
  return list;
}

const MAX_SWING = 30; // percent, either way

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length / 2;
  return s.length % 2 ? s[Math.floor(mid)] : (s[mid - 1] + s[mid]) / 2;
};
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export type Forecast = ReturnType<typeof forecast>;

// "Usual" is the median of the same weekday over the last four weeks.
export function forecast(date: string, sheet: Sheet | null, itemIds: string[], today = nyDate()) {
  const items = catalog.filter((item) => itemIds.includes(item.id));
  const weeks = [7, 14, 21, 28].map((d) => sales(addDays(date, -d), today));
  const list = effects(sheet);
  const pct = Math.max(-MAX_SWING, Math.min(MAX_SWING, sum(list.map((e) => e.pct))));
  const factor = 1 + pct / 100;

  const rows = items.map((item) => {
    const usual = Math.round(median(weeks.map((w) => w.items[item.id])));
    const tomorrow = Math.round(usual * factor);
    const last7 = [7, 6, 5, 4, 3, 2, 1].map((d) => sales(addDays(date, -d), today).items[item.id]);
    return { id: item.id, name: item.name, unit: item.unit, group: item.group, usual, tomorrow, delta: tomorrow - usual, last7 };
  });

  const main = rows.filter((r) => r.group === rows[0]?.group);
  const groupOf = (day: { items: Record<string, number> }) => sum(main.map((r) => day.items[r.id]));
  const usualTotal = sum(main.map((r) => r.usual));
  const total = sum(main.map((r) => r.tomorrow));
  const ratios = weeks.map((w) => groupOf(w) / usualTotal);

  const usualHourly = weeks[0].hourly.map((_, h) => median(weeks.map((w) => w.hourly[h])));
  const hourly = usualHourly.map((usual, h) => ({ hour: firstHour + h, usual, tomorrow: Math.round(usual * factor) }));
  const peak = hourly.slice(0, -1).reduce((best, _, h) =>
    hourly[h].tomorrow + hourly[h + 1].tomorrow > hourly[best].tomorrow + hourly[best + 1].tomorrow ? h : best, 0);

  return {
    date,
    weekday: weekday(date),
    pct,
    effects: list,
    items: rows,
    group: main.length
      ? {
          name: main[0].group,
          unit: main[0].unit,
          usual: round1(usualTotal),
          total,
          low: Math.round(total * Math.min(...ratios)),
          high: Math.round(total * Math.max(...ratios)),
        }
      : null,
    // Last 13 days of sales for the main group, oldest first.
    history: [...Array(13)].map((_, i) => {
      const day = addDays(date, i - 13);
      return { date: day, sold: groupOf(sales(day, today)) };
    }),
    hourly,
    busiest: [hourly[peak]?.hour, hourly[peak]?.hour + 2] as [number, number],
  };
}

// How "usual" alone would have done over the past two weeks, from the register's own sales.
export function baselineCheck(itemIds: string[], today = nyDate()) {
  const ids = catalog.filter((i) => itemIds.includes(i.id) && i.unit === "doz").map((i) => i.id);
  return [...Array(14)].map((_, i) => {
    const day = addDays(today, i - 13);
    const usual = sum(ids.map((id) => Math.round(median([7, 14, 21, 28].map((d) => sales(addDays(day, -d), today).items[id])))));
    const sold = sum(ids.map((id) => sales(day, today).items[id]));
    return { date: day, usual: round1(usual), sold };
  });
}
