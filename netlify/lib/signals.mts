import { shop } from "./shop.mts";
import { stringFetch } from "./string.mts";

export async function weather(date: string): Promise<string[]> {
  const query = new URLSearchParams({
    latitude: shop.lat,
    longitude: shop.lon,
    daily: "temperature_2m_max,precipitation_probability_max",
    temperature_unit: "fahrenheit",
    timezone: "America/New_York",
    start_date: date,
    end_date: date,
  });
  const { daily } = await stringFetch(`https://api.open-meteo.com/v1/forecast?${query}`);
  const high = daily.temperature_2m_max[0];
  const rain = daily.precipitation_probability_max[0];
  if (typeof high !== "number" || typeof rain !== "number")
    throw new Error(`Unexpected weather response: ${JSON.stringify(daily)}`);
  return [`Weather: high ${Math.round(high)}°F, ${rain}% chance of rain or snow`];
}

export async function events(date: string): Promise<string[]> {
  const query = new URLSearchParams({
    $select: "event_name",
    $where: [
      `start_date_time <= '${date}T${shop.closes}:00'`,
      `end_date_time >= '${date}T${shop.opens}:00'`,
      `event_borough = '${shop.borough}'`,
      `upper(event_location) like '%${shop.place}%'`,
      "event_type not like 'Sport%'",
    ].join(" AND "),
  });
  const rows = await stringFetch(`https://data.cityofnewyork.us/resource/tvpp-9vvx.json?${query}`);
  const names: string[] = rows.map((row: { event_name: string }) => row.event_name);
  return [...new Set(names)].map((name) => `Event nearby: ${name}`);
}

// sv-SE formats as "YYYY-MM-DD HH:mm", so times compare as strings.
const nyTime = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("sv-SE", {
    timeZone: "America/New_York",
    dateStyle: "short",
    timeStyle: "short",
  });

export function subwayLines(feed: any, date: string): string[] {
  const lines = feed.entity
    .map((entity: any) => entity.alert)
    .filter(
      (alert: any) =>
        /Suspended|Stops Skipped|Reroute|Reduced Service/.test(
          alert["transit_realtime.mercury_alert"]?.alert_type,
        ) &&
        alert.informed_entity.some((e: any) => shop.stops.includes(e.stop_id)) &&
        alert.active_period.some(
          (p: any) =>
            nyTime(p.start) < `${date} ${shop.closes}` &&
            (!p.end || nyTime(p.end) > `${date} ${shop.opens}`),
        ),
    )
    .map((alert: any) => {
      const text = alert.header_text.translation.find((t: any) => t.language === "en").text;
      return `Subway: ${text.replace(/\s+/g, " ").trim()}`;
    });
  return [...new Set<string>(lines)];
}

export const subway = async (date: string) =>
  subwayLines(
    await stringFetch(
      "https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json",
    ),
    date,
  );

export function schoolLines(html: string, date: string): string[] {
  const rows = (html.match(/<tr>.*?<\/tr>/gs) ?? [])
    .map((row) => ({
      days: [...row.matchAll(/<time datetime="([\d-]+)"/g)].map((m) => m[1]),
      event: row.match(/data-title="Event">(.*?)<\/td>/s)?.[1].replace(/<[^>]+>/g, "").trim() ?? "",
    }))
    .filter((row) => row.days.length && row.event);
  if (!rows.length) throw new Error("No dates found on the school calendar page");
  return rows
    .filter(
      ({ days, event }) =>
        /schools closed|students do not attend/i.test(event) && days[0] <= date && date <= days.at(-1)!,
    )
    .map(({ event }) => `Schools: ${event}`);
}

export async function schools(date: string) {
  const [year, month] = date.split("-").map(Number);
  const start = month >= 8 ? year : year - 1;
  // The main /calendar page comes back with an empty list through String, so this uses the full-year page.
  return schoolLines(
    await stringFetch(`https://www.schools.nyc.gov/calendar/${start}-${start + 1}-school-year-calendar`),
    date,
  );
}
