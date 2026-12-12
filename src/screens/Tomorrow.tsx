import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, PrinterIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { HourlyChart, MixDonut, SalesChart, SignalBar, Waterfall } from "@/components/charts";
import { Chip, ErrorNote, Panel, PanelHead, SandboxTag, Sparkline } from "@/components/parts";
import { PhoneHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { ProofLogo } from "@/components/ProofLogo";
import { api, useData, type Forecast, type Report } from "@/lib/api";
import { dayLabel, decode, hourLong, signed, timeNY } from "@/lib/format";
import { t } from "@/lib/motion";
import { sheetWord, typeLabel } from "@/screens/shopTypes";

// Plain-language status of each nightly check, for "Also checked".
export function checks(report: Report) {
  const s = report.sheet;
  const status = <T,>(value: T[] | null | undefined, normal: string, found: (n: number) => string) =>
    !s ? "Not checked yet" : value === null ? "Couldn't check" : value!.length ? found(value!.length) : normal;
  return [
    { kind: "weather", name: "Weather", status: !s ? "Not checked yet" : s.weather ? `${s.weather.highF}°F, ${s.weather.rainPct}% rain` : "Couldn't check", normal: !!s?.weather && s.weather.rainPct < 30 },
    { kind: "events", name: "Street events nearby", status: status(s?.events, "None", (n) => `${n} found`), normal: !!s && s.events?.length === 0 },
    { kind: "subway", name: "Subway at your station", status: status(s?.subway, "Normal", (n) => `${n} change${n > 1 ? "s" : ""}`), normal: !!s && s.subway?.length === 0 },
    { kind: "schools", name: "School calendar", status: status(s?.schools, "In session", () => "Closed"), normal: !!s && s.schools?.length === 0 },
  ];
}

export function Tomorrow() {
  const { data, error, loading, reload } = useData(api.report);
  const type = data?.config.type ?? "bakery";
  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-3 px-3.5 pt-2.5 md:px-5 md:pt-4">
      <PhoneHeader type={typeLabel(type)} />
      {error && <ErrorNote message={error} onRetry={reload} />}
      <AnimatePresence mode="wait" initial={false}>
        {!data ? (
          loading && (
            <motion.div key="loading" exit={{ opacity: 0 }} transition={t.exit()} className="flex flex-col items-center gap-3 py-16">
              <ProofLogo size={64} state="thinking" title="Loading tomorrow's forecast" />
              <p className="m-0 text-sm text-ink-muted">Loading tomorrow's sheet…</p>
            </motion.div>
          )
        ) : (
          <motion.div key="content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t.enter()} className="flex flex-col gap-3">
            {data.forecast ? <WithForecast report={data} fc={data.forecast} /> : <SignalsOnly report={data} />}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function Title({ report, title }: { report: Report; title: string }) {
  return (
    <div className="hidden flex-wrap items-end justify-between gap-3 md:flex">
      <div>
        <div className="label">Tomorrow · {dayLabel(report.date, "long")}</div>
        <h1 className="display m-0 mt-1 text-[32px] leading-[1.1] tracking-[-0.01em]">{title}</h1>
      </div>
      <div className="no-print flex gap-2">
        {report.forecast && <SandboxTag />}
        <Button variant="glass" onClick={() => window.print()}>
          <HugeiconsIcon icon={PrinterIcon} /> Print
        </Button>
      </div>
    </div>
  );
}

function headline(fc: Forecast, word: string) {
  if (fc.pct === 0) return `${word === "Bake" ? "Bake" : "Prep"} the usual amount`;
  return `${word} ${Math.abs(fc.pct)}% ${fc.pct > 0 ? "more" : "less"} than usual`;
}

function WithForecast({ report, fc }: { report: Report; fc: Forecast }) {
  const g = fc.group!;
  const word = report.config.type === "bakery" || !report.config.type ? "Bake" : "Prep";
  const sheetName = sheetWord(report.config.type);
  const updated = report.sheet ? timeNY(report.sheet.checkedAt) : "Not yet";
  return (
    <>
      <Title report={report} title={headline(fc, word)} />

      {/* Phone hero */}
      <Panel className="flex items-end gap-2.5 rounded-[18px] py-3 pr-3 pl-3.5 md:hidden">
        <div className="min-w-0 flex-1">
          <div className="label">Forecast · {dayLabel(fc.date)}</div>
          <h1 className="display m-0 mt-1 text-[50px] leading-none tracking-[-0.03em]">{signed(fc.pct)}%</h1>
          <div className="mt-1 text-[13px] text-ink-muted">vs. a usual {fc.weekday}</div>
        </div>
        <MiniWeek fc={fc} />
      </Panel>

      {/* Desktop stats */}
      <Panel className="hidden flex-wrap md:flex">
        {[
          ["Forecast vs usual", `${signed(fc.pct)}%`, dayLabel(fc.date)],
          [`${g.name} to ${word.toLowerCase()}`, `${g.total} ${g.unit}`, `usual ${g.usual}`],
          ["Likely range", `${g.low}–${g.high}`, g.unit],
          ["Signals checked", updated, report.sheet ? "NY time" : "runs 8 PM"],
        ].map(([label, value, note], i) => (
          <div key={label} className={`flex-[1_1_160px] px-4 py-3 ${i ? "border-l border-line" : ""}`}>
            <div className="label">{label}</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="display text-[30px] leading-none">{value}</span>
              <span className="num text-[11.5px] text-ink-muted">{note}</span>
            </div>
          </div>
        ))}
      </Panel>

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-3">
          <Panel className="hidden pt-1 pb-3 md:block">
            <PanelHead title={`${g.name} sold · last 2 weeks + tomorrow`} />
            <div className="num flex gap-3.5 px-3.5 text-[11px] text-ink-muted">
              <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-3.5 bg-ink" />Sold</span>
              <span className="flex items-center gap-1.5"><span aria-hidden className="w-3.5 border-t-2 border-dashed border-awning" />Forecast</span>
              <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-3 rounded-[2px] bg-[rgba(79,163,131,0.2)]" />Likely range</span>
            </div>
            <SalesChart fc={fc} />
          </Panel>

          <WhyPhone report={report} fc={fc} />

          <section>
            <Panel className="pt-1">
              <PanelHead title={`${sheetName} · ${fc.items.length} items`} action={<a href="#/menu" className="no-print text-[13px] font-semibold text-foreground">Edit items</a>} />
              <ItemTable fc={fc} />
            </Panel>
          </section>
          <p className="m-0 px-1 text-xs text-ink-muted md:hidden">Sales come from the sandbox register. Signals checked {updated.toLowerCase()}.</p>
        </div>

        <div className="hidden min-w-0 flex-[1_1_320px] flex-col gap-3 md:flex">
          <Panel className="pt-1 pb-3">
            <PanelHead title={`How we got to ${g.total} ${g.unit}`} />
            <Waterfall fc={fc} />
            <p className="m-0 px-3.5 pt-1.5 text-[12.5px] text-ink-muted">
              Each signal adds or removes from a usual {fc.weekday}. Signal sizes are starting estimates until Proof learns your shop.
            </p>
          </Panel>
          <Panel className="pt-1 pb-3">
            <PanelHead title="Customers by hour · tomorrow" />
            <HourlyChart fc={fc} />
            <div className="flex justify-between gap-2 px-3.5 pt-1.5 text-[12.5px] text-ink-muted">
              <span>Busiest <b className="font-semibold text-foreground">{hourLong(fc.busiest[0])}–{hourLong(fc.busiest[1])}</b></span>
              <span className="num text-[11px]">dashed = usual</span>
            </div>
          </Panel>
          <Panel className="pt-1 pb-3">
            <PanelHead title={`${g.name} mix · ${g.total} ${g.unit}`} />
            <MixDonut fc={fc} />
          </Panel>
          <AlsoChecked report={report} />
        </div>
      </div>
    </>
  );
}

function MiniWeek({ fc }: { fc: Forecast }) {
  const week = fc.history.slice(-6);
  const values = [...week.map((d) => d.sold), fc.group!.total];
  const min = Math.min(...values, fc.group!.usual) - 2;
  const max = Math.max(...values, fc.group!.usual) + 2;
  const x = (i: number) => 4 + i * (160 / 6);
  const y = (v: number) => 56 - ((v - min) / (max - min)) * 50;
  const pts = week.map((d, i) => `${x(i)},${y(d.sold)}`).join(" ");
  return (
    <svg role="img" aria-label="Sales this week with tomorrow's forecast" width="168" height="72" viewBox="0 0 168 72" className="shrink-0">
      <line x1="4" x2="164" y1={y(fc.group!.usual)} y2={y(fc.group!.usual)} stroke="var(--ink)" strokeOpacity=".35" strokeDasharray="3 3" />
      <path d={`M${x(0)},56 L${pts.replaceAll(" ", " L")} L${x(5)},56 Z`} fill="var(--ink)" fillOpacity=".07" />
      <polyline points={pts} fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={x(5)} y1={y(week[5].sold)} x2={x(6)} y2={y(fc.group!.total)} stroke="var(--awning)" strokeWidth="1.8" strokeDasharray="3 2.5" strokeLinecap="round" />
      <circle cx={x(6)} cy={y(fc.group!.total)} r="7" fill="var(--awning)" fillOpacity=".15" />
      <circle cx={x(6)} cy={y(fc.group!.total)} r="3.5" fill="var(--awning)" />
      {[...week.map((d) => d.date), fc.date].map((d, i) => (
        <text key={d} x={x(i)} y="69" textAnchor="middle" fontFamily="DM Mono, monospace" fontSize="8.5" fill={i === 6 ? "var(--text-down)" : "var(--text-muted)"}>
          {dayLabel(d, "narrow")}
        </text>
      ))}
    </svg>
  );
}

function WhyPhone({ report, fc }: { report: Report; fc: Forecast }) {
  return (
    <section className="md:hidden">
      <div className="flex h-7 items-center justify-between">
        <h2 className="label m-0 font-normal">Why · {fc.effects.length} signal{fc.effects.length === 1 ? "" : "s"}</h2>
        <a href="#/signals" className="-my-2 flex min-h-11 items-center text-[13px] font-semibold text-foreground">See all</a>
      </div>
      <Panel className="mt-1">
        <SignalBar fc={fc} />
        {fc.effects.map((e) => (
          <div key={e.label} className="flex h-10 items-center gap-2.5 border-t border-line px-2.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: e.pct >= 0 ? "var(--mustard)" : "var(--awning)" }} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{decode(e.label)}</span>
            <span className="w-[54px] text-right"><Chip value={e.pct} suffix="%" /></span>
          </div>
        ))}
        {fc.effects.length === 0 && (
          <p className="m-0 border-t border-line px-2.5 py-3 text-sm text-ink-muted">
            {report.sheet ? "Nothing unusual tomorrow, so the usual amount." : "Tonight's signals run at 8 PM. Until then this is the usual amount."}
          </p>
        )}
      </Panel>
    </section>
  );
}

function ItemTable({ fc }: { fc: Forecast }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-foreground">
        <thead>
          <tr className="label text-[10px]">
            <th scope="col" className="h-[30px] border-b border-border px-2.5 text-left font-normal md:w-[34%] md:px-3.5">Item</th>
            <th scope="col" className="h-[30px] border-b border-border w-[48px] px-1 text-center font-normal md:w-[22%] md:px-3.5 md:text-left"><span className="md:hidden">7d</span><span className="hidden md:inline">Last 7 days</span></th>
            <th scope="col" className="h-[30px] border-b border-border w-[42px] px-1 text-right font-normal md:w-[15%] md:px-3.5">Usual</th>
            <th scope="col" className="h-[30px] border-b border-border w-[70px] px-1 text-right font-normal md:w-[17%] md:px-3.5"><span className="md:hidden">Tmrw</span><span className="hidden md:inline">Tomorrow</span></th>
            <th scope="col" className="h-[30px] border-b border-border w-[52px] px-2.5 text-right font-normal md:w-[12%] md:px-3.5">Δ</th>
          </tr>
        </thead>
        <tbody>
          {fc.items.map((item) => (
            <tr key={item.id} className="h-[38px] border-b border-line last:border-b-0 md:h-10">
              <th scope="row" className="truncate px-2.5 text-left text-sm font-medium md:px-3.5 md:font-semibold">{item.name}</th>
              <td className="px-1 md:px-3.5"><div className="flex justify-center md:justify-start"><span className="md:hidden"><Sparkline values={item.last7} width={40} height={16} /></span><span className="hidden md:inline"><Sparkline values={item.last7} /></span></div></td>
              <td className="num px-1 text-right text-[13px] text-ink-muted md:px-3.5">{Math.round(item.usual)}<span className="hidden md:inline"> {item.unit}</span></td>
              <td className="num px-1 text-right text-sm font-medium md:px-3.5">{item.tomorrow} <span className="text-[11px] text-ink-muted md:text-sm md:text-foreground">{item.unit}</span></td>
              <td className="px-2.5 text-right md:px-3.5"><Chip value={item.delta} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AlsoChecked({ report }: { report: Report }) {
  const list = checks(report);
  const quiet = list.every((c) => c.normal);
  return (
    <Panel className="pt-1">
      <PanelHead title={`Also checked · ${report.sheet ? (quiet ? "all normal" : `at ${timeNY(report.sheet.checkedAt)}`) : "tonight at 8 PM"}`} />
      {list.map((c) => (
        <div key={c.kind} className="flex h-8 items-center justify-between border-t border-line px-3.5">
          <span className="text-[13px]">{c.name}</span>
          <span className={`num text-xs ${c.status === "Couldn't check" ? "text-up" : c.normal ? "text-down" : "text-foreground"}`}>{c.status}</span>
        </div>
      ))}
    </Panel>
  );
}

function SignalsOnly({ report }: { report: Report }) {
  return (
    <>
      <Title report={report} title="Tonight's signals are in. Connect a register for amounts." />
      <Panel className="flex flex-col gap-3 rounded-[18px] p-4 md:flex-row md:items-center">
        <ProofLogo size={56} title={null} />
        <div className="flex-1">
          <h1 className="display m-0 text-[26px] leading-tight md:text-[22px]">No register connected yet</h1>
          <p className="m-0 mt-1 text-sm text-ink-muted">
            Proof needs your past sales to know what a usual {dayLabel(report.date, "long")} looks like. Until then it shows tonight's signals only.
          </p>
        </div>
        <Button asChild size="lg" className="no-print">
          <a href="#/setup/register" className="no-underline">
            Connect a register <HugeiconsIcon icon={ArrowRight01Icon} />
          </a>
        </Button>
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">
        <AlsoChecked report={report} />
        <Panel className="pt-1">
          <PanelHead title="Found for tomorrow" />
          {[...(report.sheet?.events ?? []).map((e) => `Event: ${e}`), ...(report.sheet?.subway ?? []).map((s) => `Subway: ${s}`), ...(report.sheet?.schools ?? []).map((s) => `Schools: ${decode(s)}`)].map((line) => (
            <p key={line} className="m-0 border-t border-line px-3.5 py-2 text-[13px]">{line}</p>
          ))}
          {!report.sheet && <p className="m-0 border-t border-line px-3.5 py-3 text-[13px] text-ink-muted">The nightly check runs at 8 PM New York time.</p>}
        </Panel>
      </div>
    </>
  );
}
