import assert from "node:assert/strict";
import { test } from "node:test";
import { applyUpdate, emptyConfig, UpdateSchema } from "../netlify/lib/config.mts";
import { baselineCheck, effects, forecast } from "../netlify/lib/forecast.mts";
import { catalog, sales } from "../netlify/lib/register.mts";
import type { Sheet } from "../netlify/lib/sheet.mts";

const today = "2026-12-12";
const sheet = (over: Partial<Sheet> = {}): Sheet => ({
  date: "2026-12-13", checkedAt: "", weather: { highF: 50, rainPct: 10 }, events: [], subway: [], schools: [], ...over,
});
const ids = catalog.map((i) => i.id);

test("sandbox sales are stable and never exist for the future", () => {
  assert.deepEqual(sales("2026-12-01", today), sales("2026-12-01", today));
  assert.throws(() => sales("2026-12-13", today));
});

test("a quiet night forecasts the usual amount", () => {
  const fc = forecast("2026-12-13", sheet(), ids, today);
  assert.equal(fc.pct, 0);
  assert.equal(fc.weekday, "Sunday");
  for (const item of fc.items) assert.equal(item.tomorrow, Math.round(item.usual));
  assert.equal(fc.history.length, 13);
  assert.equal(fc.history.at(-1)!.date, today);
  assert.ok(fc.group!.low <= fc.group!.total && fc.group!.total <= fc.group!.high);
});

test("signals add up, and the total swing is capped at 30%", () => {
  const busy = sheet({ weather: { highF: 95, rainPct: 80 }, events: ["A", "B", "C"], subway: ["x"], schools: ["Closed"] });
  assert.deepEqual(effects(busy).map((e) => e.pct), [-8, -5, 5, 5, -4, 4]);
  assert.equal(forecast("2026-12-13", busy, ids, today).pct, -3);
  const many = sheet({ events: ["A", "B"], schools: ["Closed"] });
  assert.equal(forecast("2026-12-13", many, ids, today).pct, 14);
  const failed = sheet({ weather: null, events: null, subway: null, schools: null });
  assert.equal(forecast("2026-12-13", failed, ids, today).pct, 0);
});

test("only chosen items are forecast", () => {
  const fc = forecast("2026-12-13", null, ["lox"], today);
  assert.deepEqual(fc.items.map((i) => i.id), ["lox"]);
  assert.equal(fc.group!.name, "Spreads");
});

test("baseline check covers the last 14 days", () => {
  const rows = baselineCheck(ids, today);
  assert.equal(rows.length, 14);
  assert.equal(rows.at(-1)!.date, today);
});

test("shop updates are validated and connecting picks every item", () => {
  assert.equal(UpdateSchema.safeParse({ register: "square" }).success, false);
  assert.equal(UpdateSchema.safeParse({ items: ["nope"] }).success, false);
  assert.equal(UpdateSchema.safeParse({ admin: true }).success, false);
  const connected = applyUpdate(emptyConfig, { register: "sandbox" }, new Date("2026-12-12T20:00:00Z"));
  assert.equal(connected.items.length, catalog.length);
  assert.equal(connected.connectedAt, "2026-12-12T20:00:00.000Z");
  assert.deepEqual(applyUpdate(connected, { register: null }).items, []);
});
