import { Area, AreaChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Forecast } from "@/lib/api";
import { dateLabel, dayLabel, hourLabel, hourLong, signed } from "@/lib/format";
import { cn } from "@/lib/utils";

const axis = { fontFamily: "DM Mono, monospace", fontSize: 10, fill: "var(--text-muted)" };
const tip = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--line-strong)", color: "var(--ink)", borderRadius: 10, fontFamily: "DM Sans", fontSize: 13 },
  labelStyle: { color: "var(--ink)", fontWeight: 600 }, itemStyle: { color: "var(--ink)" },
};

// Sold (espresso), tomorrow's forecast (green dashed) and its likely range.
export function SalesChart({ fc }: { fc: Forecast }) {
  const g = fc.group!;
  const last = fc.history.at(-1)!;
  const data = [
    ...fc.history.map((d) => ({ date: d.date, sold: d.sold, forecast: d === last ? d.sold : undefined })),
    { date: fc.date, forecast: g.total, range: [g.low, g.high] as [number, number] },
  ];
  return (
    <div className="h-[200px] px-2.5 pt-1.5" role="img" aria-label={`${g.name} sold over the last 13 days, with tomorrow forecast at ${g.total} ${g.unit}, likely between ${g.low} and ${g.high}`}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 22, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" tickFormatter={(d) => dayLabel(d, "narrow")} tick={axis} tickLine={false} axisLine={false} interval={0} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={34} domain={["dataMin - 4", "dataMax + 2"]} allowDecimals={false} />
          <ReferenceLine y={g.usual} stroke="var(--ink)" strokeOpacity={0.4} strokeDasharray="4 4" label={{ value: `usual ${dayLabel(fc.date)} ${g.usual}`, position: "insideTopRight", ...axis }} />
          <Area dataKey="range" stroke="none" fill="var(--awning)" fillOpacity={0.15} isAnimationActive={false} />
          <Area dataKey="sold" stroke="var(--ink)" strokeWidth={2} fill="var(--ink)" fillOpacity={0.06} dot={false} isAnimationActive={false} />
          <Line dataKey="forecast" stroke="var(--awning)" strokeWidth={2} strokeDasharray="5 4" dot={(p) => (p.index === data.length - 1 ? <circle key="f" cx={p.cx} cy={p.cy} r={4.5} fill="var(--awning)" stroke="color-mix(in srgb, var(--awning) 30%, transparent)" strokeWidth={9} /> : <g key={p.index} />)} isAnimationActive={false} />
          <Tooltip {...tip} labelFormatter={(d) => dateLabel(String(d))} formatter={(v, name) => [Array.isArray(v) ? `${v[0]}–${v[1]} ${g.unit}` : `${v} ${g.unit}`, name === "range" ? "Likely range" : name === "sold" ? "Sold" : "Forecast"]} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HourlyChart({ fc }: { fc: Forecast }) {
  const [from, to] = fc.busiest;
  return (
    <div className="h-[130px] px-2.5" role="img" aria-label={`Customers by hour tomorrow compared with a usual ${fc.weekday}; busiest ${hourLong(from)} to ${hourLong(to)}`}>
      <ResponsiveContainer>
        <AreaChart data={fc.hourly} margin={{ top: 6, right: 8, bottom: 0, left: 8 }}>
          <ReferenceArea x1={from} x2={to} fill="var(--mustard)" fillOpacity={0.16} />
          <XAxis dataKey="hour" tickFormatter={hourLabel} tick={{ ...axis, fontSize: 9.5 }} tickLine={false} axisLine={false} interval={1} />
          <YAxis hide domain={[0, "dataMax + 4"]} />
          <Area dataKey="tomorrow" stroke="var(--awning)" strokeWidth={2} fill="var(--awning)" fillOpacity={0.14} isAnimationActive={false} />
          <Area dataKey="usual" stroke="var(--ink)" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="4 3" fill="none" isAnimationActive={false} />
          <Tooltip {...tip} labelFormatter={(h) => hourLong(Number(h))} formatter={(v, name) => [`${v} customers`, name === "usual" ? "Usual" : "Tomorrow"]} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const mixColors = ["var(--ink)", "var(--mustard)", "var(--awning)", "#8C7560", "#C9B396", "#EDC56B"];

export function MixDonut({ fc }: { fc: Forecast }) {
  const g = fc.group!;
  const rows = fc.items.filter((i) => i.group === g.name).sort((a, b) => b.tomorrow - a.tomorrow);
  const total = rows.reduce((n, r) => n + r.tomorrow, 0) || 1;
  return (
    <div className="flex items-center gap-3.5 px-3.5 pt-0.5">
      <div className="relative size-[100px] shrink-0" role="img" aria-label={`Tomorrow's ${g.name.toLowerCase()} mix: ${rows.map((r) => `${r.name} ${r.tomorrow}`).join(", ")} ${g.unit}`}>
        <PieChart width={100} height={100}>
          <Pie data={rows} dataKey="tomorrow" nameKey="name" innerRadius={31} outerRadius={45} paddingAngle={2} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
            {rows.map((r, i) => (
              <Cell key={r.id} fill={mixColors[i % mixColors.length]} />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="display text-xl leading-none">{g.total}</span>
          <span className="num text-[9px] text-ink-muted uppercase">{g.unit}</span>
        </div>
      </div>
      <ul className="m-0 flex-1 list-none p-0">
        {rows.map((r, i) => (
          <li key={r.id} className="flex h-6 items-center gap-2 text-[13px]">
            <span aria-hidden className="size-[9px] rounded-[2px]" style={{ background: mixColors[i % mixColors.length] }} />
            <span className="flex-1">{r.name.replace(/ bagels$/, "")}</span>
            <span className="num text-[12.5px]">{r.tomorrow}</span>
            <span className="num w-[34px] text-right text-[11.5px] text-ink-muted">{Math.round((r.tomorrow / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Usual amount, plus or minus each signal, equals tomorrow.
export function Waterfall({ fc }: { fc: Forecast }) {
  const g = fc.group!;
  const steps = fc.effects.map((e) => ({ label: e.label, amount: Math.round(g.usual * e.pct) / 100 }));
  let running = g.usual;
  const positions = steps.map((s) => {
    const start = running;
    running += s.amount;
    return { ...s, from: Math.min(start, running), to: Math.max(start, running) };
  });
  const max = Math.max(g.usual, g.total, ...positions.map((p) => p.to)) * 1.05;
  const pct = (n: number) => `${(n / max) * 100}%`;
  const row = (label: string, from: number, to: number, color: string, value: string, valueClass: string, strong = false) => (
    <div key={label} className="flex h-[30px] items-center gap-2.5 px-3.5">
      <span className={cn("w-32 truncate text-[13px]", strong && "font-semibold")} title={label}>{label}</span>
      <span aria-hidden className="relative h-3.5 flex-1">
        <span className="absolute inset-y-0 rounded-[3px]" style={{ left: pct(from), width: `max(2px, ${pct(to - from)})`, background: color }} />
      </span>
      <span className={cn("num w-10 text-right text-[12.5px] font-medium", valueClass)}>{value}</span>
    </div>
  );
  const sentence = [`Usual ${g.usual} ${g.unit}`, ...steps.map((s) => `${s.amount >= 0 ? "plus" : "minus"} ${Math.abs(s.amount).toFixed(1)} for ${s.label}`), `equals ${g.total}`].join(", ");
  return (
    <div role="img" aria-label={sentence} className="pt-0.5">
      {row(`Usual ${fc.weekday}`, 0, g.usual, "color-mix(in srgb, var(--ink) 30%, transparent)", String(g.usual), "text-foreground")}
      {positions.map((p) =>
        row(p.label, p.from, p.to, p.amount >= 0 ? "var(--mustard)" : "var(--awning)", `${p.amount >= 0 ? "+" : "−"}${Math.abs(p.amount).toFixed(1)}`, p.amount >= 0 ? "text-up" : "text-down"),
      )}
      {row("Tomorrow", 0, g.total, "var(--ink)", String(g.total), "text-foreground", true)}
    </div>
  );
}

// Phone: one bar made of the usual amount and each signal.
export function SignalBar({ fc }: { fc: Forecast }) {
  const parts = [{ label: "Usual", size: 100, color: "color-mix(in srgb, var(--ink) 30%, transparent)" }, ...fc.effects.map((e, i) => ({
    label: e.label,
    size: Math.abs(e.pct),
    color: e.pct >= 0 ? (i % 2 ? "#EDC56B" : "var(--mustard)") : "var(--awning)",
  }))];
  const total = parts.reduce((n, p) => n + p.size, 0);
  return (
    <div className="px-2.5 pt-2.5 pb-2">
      <div role="img" aria-label={`Tomorrow built from the usual amount ${fc.effects.map((e) => `${signed(e.pct)}% for ${e.label}`).join(", ") || "with no changes"}`} className="flex h-2 gap-0.5 overflow-hidden rounded">
        {parts.map((p) => (
          <span key={p.label} className="block h-full" style={{ width: `${(p.size / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <div className="num mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[10px] text-ink-muted">
        {parts.map((p) => (
          <span key={p.label} className="flex max-w-40 items-center gap-1 truncate">
            <span aria-hidden className="size-[7px] shrink-0 rounded-[2px]" style={{ background: p.color }} />
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}
