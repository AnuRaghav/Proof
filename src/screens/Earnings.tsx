// Track A owns this file. Basic Phase 0 version: add charts and revenue by week per the brief (Earnings).
import { Loaded, Page, Panel, SandboxTag } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { money } from "@/lib/format";

export function Earnings() {
  const sources = useBusinessData(api.sources);
  return (
    <Page title="Earnings" about="Requests found, replies sent, orders won and revenue, by source.">
      <Loaded state={sources}>
        {(s) => (
          <>
            <Panel className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
              <span className="label">Last {s.windowDays} days</span>
              <span><span className="num">{s.total.found}</span> found</span>
              <span><span className="num">{s.total.matched}</span> matched you</span>
              <span><span className="num">{s.total.replied}</span> replies sent</span>
              <span><span className="num">{s.total.won}</span> orders won</span>
              <span className="num">{money(s.total.revenueCents)}</span>
              {s.sandbox && <SandboxTag />}
            </Panel>
            <Panel className="overflow-x-auto p-1">
              <table className="w-full text-left text-sm">
                <thead className="label text-[10.5px]">
                  <tr><th className="p-3 font-normal">Source</th><th className="p-3 font-normal">Found</th><th className="p-3 font-normal">Matched</th><th className="p-3 font-normal">Replied</th><th className="p-3 font-normal">Won</th><th className="p-3 font-normal">Revenue</th></tr>
                </thead>
                <tbody>
                  {s.sources.map((src) => (
                    <tr key={src.kind} className="border-t border-line">
                      <td className="p-3">{src.label}</td>
                      <td className="num p-3">{src.found}</td>
                      <td className="num p-3">{src.matched}</td>
                      <td className="num p-3">{src.replied}</td>
                      <td className="num p-3">{src.won}</td>
                      <td className="num p-3">{money(src.revenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <p className="m-0 text-xs text-ink-muted">Whop fees: not shown yet (Track C confirms Whop's fees).</p>
          </>
        )}
      </Loaded>
    </Page>
  );
}
