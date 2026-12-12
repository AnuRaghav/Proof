import { HugeiconsIcon } from "@hugeicons/react";
import { CloudIcon, School01Icon, Ticket01Icon, Train01Icon } from "@hugeicons/core-free-icons";
import { ErrorNote, LoadingRows, Panel, Chip } from "@/components/parts";
import { PhoneHeader } from "@/components/Shell";
import { api, useData, type Report } from "@/lib/api";
import { dayLabel, decode, timeNY } from "@/lib/format";
import { checks } from "@/screens/Tomorrow";
import { typeLabel } from "@/screens/shopTypes";

const sources = {
  weather: { icon: CloudIcon, source: "Open-Meteo forecast", url: "https://open-meteo.com/", what: "Tomorrow's high and chance of rain or snow at the shop." },
  events: { icon: Ticket01Icon, source: "NYC permitted events", url: "https://data.cityofnewyork.us/d/tvpp-9vvx", what: "City permits for street fairs, markets and closures near the shop during opening hours." },
  subway: { icon: Train01Icon, source: "MTA subway alerts", url: "https://new.mta.info/alerts", what: "Suspensions, skipped stops and reroutes at 14 St–Union Sq during opening hours." },
  schools: { icon: School01Icon, source: "NYC Public Schools calendar", url: "https://www.schools.nyc.gov/calendar", what: "Days when public schools are closed." },
} as const;

function found(report: Report, kind: keyof typeof sources): string[] {
  const s = report.sheet;
  if (!s) return [];
  if (kind === "weather") return s.weather ? [`High ${s.weather.highF}°F, ${s.weather.rainPct}% chance of rain or snow`] : [];
  return (s[kind] ?? []).map(decode);
}

export function Signals() {
  const { data, error, reload } = useData(api.report);
  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-3 px-3.5 pt-2.5 md:px-5 md:pt-4">
      <PhoneHeader type={typeLabel(data?.config.type ?? "bakery")} />
      <div>
        <div className="label">{data ? `For ${dayLabel(data.date, "long")}` : "Signals"}</div>
        <h1 className="display m-0 mt-1 text-[32px] leading-[1.1] tracking-[-0.01em]">What Proof checked for tomorrow</h1>
        {data && (
          <p className="m-0 mt-1.5 text-sm text-ink-muted">
            {data.sheet ? `Checked at ${timeNY(data.sheet.checkedAt)}, through String.` : "The nightly check runs at 8 PM New York time. Nothing has been checked for tomorrow yet."}
          </p>
        )}
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!data && !error && <Panel><LoadingRows rows={6} /></Panel>}
      {data && (
        <div className="grid gap-3 md:grid-cols-2">
          {checks(data).map((c) => {
            const meta = sources[c.kind as keyof typeof sources];
            const effects = data.forecast?.effects.filter((e) => e.kind === c.kind) ?? [];
            const lines = found(data, c.kind as keyof typeof sources);
            return (
              <Panel key={c.kind} className="flex flex-col pt-3">
                <div className="flex items-start gap-3 px-3.5">
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-bg">
                    <HugeiconsIcon icon={meta.icon} className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="m-0 text-[15px] font-semibold">{c.name}</h2>
                    <p className="m-0 text-[13px] text-ink-muted">{meta.what}</p>
                  </div>
                  <span className={`num shrink-0 pt-0.5 text-xs ${c.status === "Couldn't check" ? "text-up" : c.normal ? "text-down" : "text-foreground"}`}>{c.status}</span>
                </div>
                <ul className="m-0 mt-2.5 list-none p-0">
                  {lines.map((line, i) => (
                    <li key={line} className="flex min-h-10 items-center gap-2.5 border-t border-line px-3.5 py-2 text-[13px]">
                      <span className="flex-1">{line}</span>
                      {(c.kind === "events" ? effects.filter((e) => decode(e.label) === line) : i === 0 ? effects : []).map((e) => (
                        <Chip key={e.label} value={e.pct} suffix="%" />
                      ))}
                    </li>
                  ))}
                  {c.status === "Couldn't check" && (
                    <li className="border-t border-line px-3.5 py-2 text-[13px] text-ink-muted">The source didn't answer tonight. Tomorrow's sheet leaves this signal out.</li>
                  )}
                </ul>
                <a href={meta.url} target="_blank" rel="noreferrer" className="mt-auto border-t border-line px-3.5 py-2.5 text-[12.5px] font-semibold text-foreground">
                  Source: {meta.source}
                </a>
              </Panel>
            );
          })}
        </div>
      )}
      {data && (
        <p className="m-0 px-1 text-[12.5px] text-ink-muted">
          Signal sizes (rain −8%, an event +5%, subway changes −4%, schools closed +4%) are starting estimates. Proof will learn your shop's own sizes once it has a few months of sales beside saved signals.
        </p>
      )}
    </main>
  );
}
