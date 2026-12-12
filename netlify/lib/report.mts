import { readConfig } from "./config.mts";
import { tomorrow } from "./dates.mts";
import { forecast } from "./forecast.mts";
import { shop } from "./shop.mts";
import { currentSheet, type Sheet } from "./sheet.mts";
import type { Forecast } from "./forecast.mts";

export async function currentReport() {
  const [config, sheet] = await Promise.all([readConfig(), currentSheet()]);
  const date = sheet?.date ?? tomorrow();
  const fc = config.register && config.items.length ? forecast(date, sheet, config.items) : null;
  return { shop, config, date, sheet, forecast: fc };
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

// Twilio rejects replies over 1,600 characters, so lists are cut short.
export function sheetText(sheet: Sheet | null, fc: Forecast | null) {
  if (!sheet && !fc) return "No current bake sheet. The nightly run has not finished or it failed.";
  const lines = [`${shop.name}, ${fc?.weekday ?? ""} ${sheet?.date ?? fc?.date}`.replace("  ", " ")];
  if (fc?.group) {
    lines.push(`Bake ${signed(fc.pct)}% vs a usual ${fc.weekday}: ${fc.group.total} ${fc.group.unit} ${fc.group.name.toLowerCase()} (usual ${fc.group.usual}).`);
    for (const item of fc.items) lines.push(`${item.name}: ${item.tomorrow} ${item.unit} (${signed(item.delta)})`);
  }
  if (sheet) {
    lines.push("Why:");
    if (sheet.weather) lines.push(`Weather: high ${sheet.weather.highF}°F, ${sheet.weather.rainPct}% chance of rain or snow`);
    for (const e of (sheet.events ?? []).slice(0, 3)) lines.push(`Event nearby: ${e}`);
    for (const s of (sheet.subway ?? []).slice(0, 2)) lines.push(`Subway: ${s}`);
    for (const s of sheet.schools ?? []) lines.push(`Schools: ${s}`);
    for (const k of ["weather", "events", "subway", "schools"] as const)
      if (sheet[k] === null) lines.push(`Could not check ${k}`);
  } else lines.push("Tonight's signals are not checked yet.");
  if (!fc) lines.push("No register connected, so no bake amounts.");
  else lines.push("Sales from the sandbox register.");
  return lines.join("\n");
}
