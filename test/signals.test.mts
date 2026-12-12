import assert from "node:assert/strict";
import { test } from "node:test";
import { tomorrow } from "../netlify/lib/dates.mts";
import { buildSheet } from "../netlify/lib/sheet.mts";
import { schoolLines, subwayLines } from "../netlify/lib/signals.mts";

test("tomorrow follows the New York date across midnight UTC and clock changes", () => {
  assert.equal(tomorrow(new Date("2026-12-13T01:00:00Z")), "2026-12-13");
  assert.equal(tomorrow(new Date("2026-11-01T01:00:00Z")), "2026-11-01");
  assert.equal(tomorrow(new Date("2027-01-01T01:00:00Z")), "2027-01-01");
});

const alert = (type: string, stop: string, start: string, end?: string) => ({
  alert: {
    active_period: [{ start: Date.parse(start) / 1000, end: end && Date.parse(end) / 1000 }],
    informed_entity: [{ stop_id: stop }],
    header_text: { translation: [{ language: "en", text: `${type} ${stop}` }] },
    "transit_realtime.mercury_alert": { alert_type: type },
  },
});

test("subway keeps only disruptions at the shop's stations during opening hours", () => {
  const entity = [
    alert("Planned - Suspended", "L03", "2026-12-13T05:00:00Z", "2026-12-14T05:00:00Z"),
    alert("Planned - Reroute", "R20", "2026-12-01T05:00:00Z"),
    alert("Planned - Suspended", "A01", "2026-12-13T05:00:00Z"),
    alert("Planned - Suspended", "635", "2026-12-13T04:00:00Z", "2026-12-13T10:00:00Z"),
    alert("Boarding Change", "635", "2026-12-13T05:00:00Z"),
  ];
  assert.deepEqual(subwayLines({ entity }, "2026-12-13"), [
    "Planned - Suspended L03",
    "Planned - Reroute R20",
  ]);
});

test("schools covers every day of a break and fails loudly if the page changes", () => {
  const html = `<tr><td data-title="Date"><span><time datetime="2026-12-24">December 24</time>&ndash;<time datetime="2027-01-01">January 1</time></span></td>
    <td data-title="Event"><span>Winter Recess, <span class="badge">schools closed</span></span></td></tr>`;
  const closed = ["Winter Recess, schools closed"];
  assert.deepEqual(schoolLines(html, "2026-12-23"), []);
  assert.deepEqual(schoolLines(html, "2026-12-24"), closed);
  assert.deepEqual(schoolLines(html, "2027-01-01"), closed);
  assert.deepEqual(schoolLines(html, "2027-01-02"), []);
  assert.throws(() => schoolLines("<html></html>", "2026-12-24"));
});

test("a failed check is saved as null, and all failing throws", async () => {
  const ok = async () => ["a"];
  const bad = async () => { throw new Error("down"); };
  const weather = async () => ({ highF: 50, rainPct: 10 });
  const sheet = await buildSheet("2026-12-13", { weather, events: ok, subway: bad, schools: ok });
  assert.deepEqual(sheet.weather, { highF: 50, rainPct: 10 });
  assert.equal(sheet.subway, null);
  await assert.rejects(buildSheet("2026-12-13", { weather: bad, events: bad, subway: bad, schools: bad }));
});
