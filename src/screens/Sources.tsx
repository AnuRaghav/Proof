// Track A owns this file. Where String looks for requests and what each source found (brief: "Sources").
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type SourcesResponse } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, foundWhere, whenNY } from "@/lib/format";

export function Sources() {
  const sources = useBusinessData(api.sources);
  const [searching, setSearching] = useState(false);
  const searchNow = async () => {
    setSearching(true);
    try {
      await api.searchNow();
      toast.success("Searching now. New finds show here in a minute or two.");
      // The run marks itself running within a few seconds; the page then refreshes until it ends.
      setTimeout(sources.reload, 4_000);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSearching(false);
    }
  };
  return (
    <Page
      title="Sources"
      about="Where String looks for people asking for catering, and what each place has found."
      action={<Button className="min-h-11" disabled={searching} onClick={searchNow}>{searching ? "Starting…" : "Search now"}</Button>}
    >
      <Loaded state={sources}>{(s) => <SourcesBody s={s} onTick={sources.reload} />}</Loaded>
    </Page>
  );
}

/** A run that started over 20 minutes ago and never finished has died (background functions stop at 15). */
const isRunning = (run?: { running?: boolean; at: string }) => Boolean(run?.running && Date.now() - Date.parse(run.at) < 20 * 60_000);

function SourcesBody({ s, onTick }: { s: SourcesResponse; onTick: () => void }) {
  const { business } = useBusiness();
  const anyRunning = s.sources.some((src) => isRunning(src.lastRun));
  // While a search runs, refresh every 10 seconds so results appear without reloading.
  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(onTick, 10_000);
    return () => clearInterval(id);
  }, [anyRunning, onTick]);
  return (
    <>
      {s.sandbox && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <SandboxTag /> Demo requests and orders are made up and carry this tag. Finds from String don't.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.sources.map((src) => (
          <Panel key={src.kind} className="flex flex-col gap-2 p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-base font-semibold">{src.label}</h2>
              {isRunning(src.lastRun) ? <Pill tone="needs">Searching…</Pill> : <Pill tone={src.on ? "done" : "neutral"}>{src.on ? "On" : "Off"}</Pill>}
            </div>
            {src.note && <p className="m-0 text-xs text-ink-muted">{src.note}</p>}
            <dl className="m-0 grid grid-cols-3 gap-2 pt-1">
              <Stat label="This week" value={src.foundThisWeek} />
              <Stat label={`Matched ${business ? "you" : ""}`} value={src.matched} />
              <Stat label="Won" value={src.won} />
            </dl>
            {src.lastRun && isRunning(src.lastRun) && <p className="m-0 text-xs text-ink-muted">Searching now, started {ago(src.lastRun.at)}. Results show here when it's done.</p>}
            {src.lastRun && !isRunning(src.lastRun) && (
              <p className={`m-0 text-xs ${src.lastRun.error ? "text-up" : "text-ink-muted"}`}>
                {src.lastRun.running ? "Last search didn't finish. Started" : "Last searched"} {ago(src.lastRun.at)}
                {src.lastRun.running
                  ? "."
                  : src.lastRun.error
                  ? `: failed (${src.lastRun.error})`
                  : `: ${src.lastRun.candidates} post${src.lastRun.candidates === 1 ? "" : "s"} checked, ${src.lastRun.saved} new request${src.lastRun.saved === 1 ? "" : "s"}`}
                {src.lastRun.sandbox ? " (sandbox)" : ""}
              </p>
            )}
          </Panel>
        ))}
      </div>
      <p className="m-0 text-xs text-ink-muted">"Matched" and "Won" are for the last {s.windowDays} days.</p>

      <h2 className="label m-0 mt-2 font-normal">Recent finds, for every business</h2>
      <Panel as="div" className="divide-y divide-line">
        {s.recent.length === 0 && <p className="m-0 p-4 text-sm text-ink-muted">Nothing found yet. String is searching the sources above.</p>}
        {s.recent.map(({ request, matchedBusinesses }) => (
          <article key={request.id} className="flex flex-col gap-1.5 p-4 text-sm">
            <p className="m-0">“{request.text.length > 280 ? `${request.text.slice(0, 280)}…` : request.text}”</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
              <span>Found {foundWhere[request.source]} {ago(request.foundAt)}</span>
              {request.wants.headcount && <span>· {request.wants.headcount} people</span>}
              {request.wants.eventAt && <span>· {whenNY(request.wants.eventAt)}</span>}
              {request.sandbox ? <SandboxTag /> : <a className="underline underline-offset-4" href={request.url} target="_blank" rel="noopener noreferrer">open post</a>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {matchedBusinesses.length > 0 ? (
                matchedBusinesses.map((name) => <Pill key={name} tone={name === business?.name ? "needs" : "done"}>Sent to {name === business?.name ? "you" : name}</Pill>)
              ) : (
                <Pill>{request.status === "expired" ? "Expired, no match" : request.status === "skipped" ? "Not a request" : "Not matched yet"}</Pill>
              )}
            </div>
          </article>
        ))}
      </Panel>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <dt className="label text-[10px]">{label}</dt>
      <dd className="num m-0 text-lg">{value}</dd>
    </div>
  );
}
