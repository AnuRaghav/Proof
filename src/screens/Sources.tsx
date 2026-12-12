// Track A owns this file. Basic Phase 0 version: design it per the brief (Sources).
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { ago, sourceLabel } from "@/lib/format";

export function Sources() {
  const sources = useBusinessData(api.sources);
  return (
    <Page title="Sources" about="Where String looks for requests and what each one has found.">
      <Loaded state={sources}>
        {(s) => (
          <>
            {s.sandbox && <div><SandboxTag /></div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {s.sources.map((src) => (
                <Panel key={src.kind} className="flex flex-col gap-1 p-4 text-sm">
                  <div className="flex items-center justify-between"><strong>{src.label}</strong><Pill tone={src.on ? "done" : "neutral"}>{src.on ? "on" : "off"}</Pill></div>
                  <span className="text-ink-muted">
                    <span className="num">{src.foundThisWeek}</span> found this week · <span className="num">{src.matched}</span> matched you · <span className="num">{src.won}</span> won ({s.windowDays} days)
                  </span>
                </Panel>
              ))}
            </div>
            <h2 className="label m-0 font-normal">Recent finds</h2>
            <Panel as="div" className="divide-y divide-line">
              {s.recent.map(({ request, matchedBusinesses }) => (
                <div key={request.id} className="flex flex-col gap-1 p-4 text-sm">
                  <span>“{request.text}”</span>
                  <span className="text-ink-muted">
                    {sourceLabel[request.source]} · {ago(request.foundAt)} · {matchedBusinesses.length ? `sent to ${matchedBusinesses.join(", ")}` : request.status === "expired" ? "expired, no match" : "no match yet"}
                  </span>
                </div>
              ))}
            </Panel>
          </>
        )}
      </Loaded>
    </Page>
  );
}
