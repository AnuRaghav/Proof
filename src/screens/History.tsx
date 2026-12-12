import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ErrorNote, LoadingRows, Panel, PanelHead, SandboxTag } from "@/components/parts";
import { PhoneHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { api, useData } from "@/lib/api";
import { dateLabel, dayLabel, timeNY } from "@/lib/format";

const axis = { fontFamily: "DM Mono, monospace", fontSize: 10, fill: "var(--text-muted)" };

export function History() {
  const { data, error, reload } = useData(api.history);
  const rows = data?.baseline ?? [];
  const misses = rows.map((r) => Math.abs(r.sold - r.usual) / r.sold);
  const avgMiss = misses.length ? Math.round((misses.reduce((a, b) => a + b, 0) / misses.length) * 100) : 0;

  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-3 px-3.5 pt-2.5 md:px-5 md:pt-4">
      <PhoneHeader type="Bakery" />
      <div>
        <div className="label">Last two weeks</div>
        <h1 className="display m-0 mt-1 text-[32px] leading-[1.1] tracking-[-0.01em]">How close "usual" gets</h1>
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!data && !error && <Panel><LoadingRows rows={6} /></Panel>}

      {data && !data.baseline && (
        <Panel className="p-4">
          <h2 className="m-0 text-[15px] font-semibold">Connect a register to see history</h2>
          <p className="m-0 mt-1 text-sm text-ink-muted">History compares what Proof would have said with what you actually sold.</p>
          <Button asChild className="mt-3"><a href="#/setup/register" className="no-underline">Connect a register</a></Button>
        </Panel>
      )}

      {data?.baseline && (
        <div className="flex flex-wrap items-start gap-3">
          <Panel className="min-w-0 flex-[2_1_520px] pt-1 pb-3">
            <PanelHead title="Bagels · sold vs usual" action={<SandboxTag />} />
            <div className="h-[220px] px-2.5" role="img" aria-label={`Bagels sold each day over two weeks against the usual amount; average miss ${avgMiss}%`}>
              <ResponsiveContainer>
                <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="date" tickFormatter={(d) => dayLabel(d, "narrow")} tick={axis} tickLine={false} axisLine={false} interval={0} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} width={34} domain={["dataMin - 3", "dataMax + 3"]} allowDecimals={false} />
                  <Line dataKey="sold" stroke="var(--ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line dataKey="usual" stroke="var(--awning)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                  <Tooltip labelFormatter={(d) => dateLabel(String(d))} formatter={(v, n) => [`${v} doz`, n === "sold" ? "Sold" : "Usual"]} contentStyle={{ background: "var(--popover)", border: "1px solid var(--line-strong)", borderRadius: 10, fontSize: 13 }} labelStyle={{ color: "var(--ink)" }} itemStyle={{ color: "var(--ink)" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="m-0 px-3.5 pt-1.5 text-[12.5px] text-ink-muted">
              "Usual" is the median of the same weekday over the four weeks before. It misses by {avgMiss}% on average here, before any signals. That's the number signals have to beat.
            </p>
          </Panel>

          <Panel className="min-w-0 flex-[1_1_320px] pt-1">
            <PanelHead title="Day by day" />
            <table className="w-full border-collapse">
              <thead>
                <tr className="label text-[10px]">
                  <th scope="col" className="h-[30px] border-b border-border px-3.5 text-left font-normal">Day</th>
                  <th scope="col" className="border-b border-border px-2 text-right font-normal">Usual</th>
                  <th scope="col" className="border-b border-border px-2 text-right font-normal">Sold</th>
                  <th scope="col" className="border-b border-border px-3.5 text-right font-normal">Miss</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((r) => (
                  <tr key={r.date} className="h-9 border-b border-line last:border-b-0">
                    <th scope="row" className="px-3.5 text-left text-[13px] font-medium">{dateLabel(r.date)}</th>
                    <td className="num px-2 text-right text-[13px] text-ink-muted">{r.usual}</td>
                    <td className="num px-2 text-right text-[13px]">{r.sold}</td>
                    <td className="num px-3.5 text-right text-xs">{Math.round((Math.abs(r.sold - r.usual) / r.sold) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      )}

      {data && (
        <Panel className="pt-1">
          <PanelHead title={`Saved nightly sheets · ${data.sheets.length}`} />
          {data.sheets.length === 0 && (
            <p className="m-0 border-t border-line px-3.5 py-3 text-[13px] text-ink-muted">
              Each night's signals are saved here after the 8 PM check, so later Proof can learn what each signal really did to your sales.
            </p>
          )}
          {data.sheets.map((s) => (
            <div key={s.date} className="flex min-h-10 flex-wrap items-center gap-x-3 border-t border-line px-3.5 py-2 text-[13px]">
              <span className="w-28 font-semibold">{dateLabel(s.date)}</span>
              <span className="flex-1 text-ink-muted">
                {s.weather ? `${s.weather.highF}°F, ${s.weather.rainPct}% rain` : "Weather not checked"} · {s.events?.length ?? 0} event{s.events?.length === 1 ? "" : "s"} · {s.subway?.length ?? 0} subway change{s.subway?.length === 1 ? "" : "s"}{s.schools?.length ? " · schools closed" : ""}
              </span>
              <span className="num text-xs text-ink-muted">{timeNY(s.checkedAt)}</span>
            </div>
          ))}
        </Panel>
      )}
    </main>
  );
}
