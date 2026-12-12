import { addDays, nyDate } from "./dates.mts";

// The sandbox register: one demo Union Square bakery with made-up but stable sales.
// Same date in, same sales out, so every page and test sees the same history.

export type Item = { id: string; name: string; unit: "doz" | "lb"; group: string; base: number };

export const catalog: Item[] = [
  { id: "plain", name: "Plain bagels", unit: "doz", group: "Bagels", base: 7 },
  { id: "everything", name: "Everything bagels", unit: "doz", group: "Bagels", base: 8.5 },
  { id: "sesame", name: "Sesame bagels", unit: "doz", group: "Bagels", base: 5 },
  { id: "wheat", name: "Whole wheat bagels", unit: "doz", group: "Bagels", base: 3.5 },
  { id: "cream-cheese", name: "Cream cheese", unit: "lb", group: "Spreads", base: 10 },
  { id: "lox", name: "Lox", unit: "lb", group: "Spreads", base: 2.6 },
];

// Sunday first, matching Date.getUTCDay().
const dayShape = [1.3, 0.85, 0.85, 0.9, 0.95, 1.05, 1.35];
// Share of the day's customers in each hour from 6am to 7pm.
const hourShape = [3, 7, 13, 12, 9, 7, 8, 8, 6, 5, 6, 7, 5, 4];
export const firstHour = 6;

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h += 0x6d2b79f5;
  let t = h;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const shapeOf = (date: string) => dayShape[new Date(`${date}T12:00:00Z`).getUTCDay()];

export type DaySales = { date: string; items: Record<string, number>; hourly: number[] };

export function sales(date: string, today = nyDate()): DaySales {
  if (date > today) throw new Error(`No sales yet for ${date}`);
  const busy = shapeOf(date) * (0.88 + 0.24 * random(`${date}:day`));
  const items = Object.fromEntries(
    catalog.map((item) => [item.id, Math.max(0, Math.round(item.base * busy * (0.9 + 0.2 * random(`${date}:${item.id}`))))]),
  );
  const customers = 320 * busy;
  const total = hourShape.reduce((a, b) => a + b, 0);
  const hourly = hourShape.map((share, i) =>
    Math.round((customers * share * (0.85 + 0.3 * random(`${date}:h${i}`))) / total),
  );
  return { date, items, hourly };
}

export const salesBetween = (from: string, to: string, today = nyDate()) => {
  const days: DaySales[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(sales(d, today));
  return days;
};
