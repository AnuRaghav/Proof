// Track A owns this file. Found → matched → replied → paid, revenue by week and by source (brief: "Earnings").
import { Loaded, Page, Panel, SandboxTag } from "@/components/parts";
import { api, type AdsResponse, type SourcesResponse } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { money } from "@/lib/format";
import { PROMO_CHANNELS } from "../../netlify/lib/offers.mts";

export function Earnings() {
  const sources = useBusinessData(api.sources);
  const ads = useBusinessData(api.ads);
  return (
    <Page title="Earnings" about="Requests found, replies sent, orders won and revenue, by source.">
      <Loaded state={sources}>{(s) => <EarningsBody s={s} />}</Loaded>
      {ads.data && <AdsLine ads={ads.data} />}
    </Page>
  );
}

/** Orders that came from the business's own posts (Promote), over the last 30 days. */
function AdsLine({ ads }: { ads: AdsResponse }) {
  const { posted, orders, revenueCents } = ads.results;
  return (
    <section aria-label="From your posts" className="flex flex-col gap-2">
      <h2 className="label m-0 text-xs">From your posts (Promote)</h2>
      <Panel className="flex flex-wrap items-baseline justify-between gap-3 p-4 text-sm">
        <span>
          <span className="num">{posted}</span> {posted === 1 ? "post" : "posts"} · <span className="num">{orders}</span> {orders === 1 ? "order" : "orders"}
        </span>
        <span className="num text-lg font-semibold">{money(revenueCents)}</span>
        {posted === 0 && <span className="w-full text-ink-muted">No posts yet. <a href="#/promote">Draft this week's posts</a>.</span>}
      </Panel>
    </section>
  );
}

function EarningsBody({ s }: { s: SourcesResponse }) {
  const t = s.total;
  const steps = [
    { label: "Found", value: t.found, about: "requests String found, for every business" },
    { label: "Matched you", value: t.matched },
    { label: "Replied", value: t.replied, about: "replies you sent" },
    { label: "Paid", value: t.won, about: "orders won" },
  ];
  const weeks = s.revenueByWeek ?? [];
  const maxWeek = Math.max(1, ...weeks.map((w) => w.revenueCents));
  const fees = s.estimatedFeesCents ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        <span className="label">Last {s.windowDays} days</span>
        {s.sandbox && <SandboxTag />}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Panel className="flex flex-col gap-1 p-4">
          <span className="label text-[10px]">Revenue</span>
          <span className="num text-[28px] leading-none">{money(t.revenueCents)}</span>
          <span className="text-xs text-ink-muted">
            from {t.won} order{t.won === 1 ? "" : "s"}
            {s.refundedCents ? `, after ${money(s.refundedCents)} refunded` : ""}
          </span>
        </Panel>
        <Panel className="flex flex-col gap-1 p-4">
          <span className="label text-[10px]">Whop fees (estimate)</span>
          <span className="num text-[28px] leading-none">{money(fees)}</span>
          <span className="text-xs text-ink-muted">2.7% + $0.30 per payment, Whop's published card rate</span>
        </Panel>
        <Panel className="flex flex-col gap-1 p-4">
          <span className="label text-[10px]">After fees (estimate)</span>
          <span className="num text-[28px] leading-none">{money(Math.max(0, t.revenueCents - fees))}</span>
          <span className="text-xs text-ink-muted">before payout fees</span>
        </Panel>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="label m-0 font-normal">From request to paid order</h2>
        <Panel className="flex flex-col gap-2.5 p-4">
          {steps.map((step) => (
            <div key={step.label} className="grid grid-cols-[110px_1fr_48px] items-center gap-3 text-sm">
              <span>{step.label}</span>
              <div className="h-3 rounded-full bg-neutral-bg" role="presentation">
                <div className="h-3 rounded-full bg-awning" style={{ width: `${t.found ? Math.max(2, (step.value / t.found) * 100) : 0}%` }} />
              </div>
              <span className="num text-right">{step.value}</span>
            </div>
          ))}
          <p className="m-0 text-xs text-ink-muted">Found counts requests for every business on Proof; the rest are yours.</p>
        </Panel>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="label m-0 font-normal">Revenue by week</h2>
        <Panel className="p-4">
          <div className="flex h-40 items-end gap-2" role="img" aria-label={weeks.map((w) => `Week of ${w.weekStart}: ${money(w.revenueCents)}`).join("; ")}>
            {weeks.map((w) => (
              <div key={w.weekStart} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="num text-[10.5px] text-ink-muted">{w.revenueCents ? money(w.revenueCents) : ""}</span>
                <div className="w-full max-w-12 rounded-t-[6px] bg-mustard" style={{ height: `${(w.revenueCents / maxWeek) * 75}%`, minHeight: w.revenueCents ? 4 : 0 }} />
                <span className="num text-[10.5px] text-ink-muted">{new Date(`${w.weekStart}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      {s.byCode && s.byCode.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">First-order codes</h2>
          <Panel as="div" className="divide-y divide-line">
            {s.byCode.map((c) => (
              <div key={c.code} className="flex flex-wrap items-baseline justify-between gap-3 p-4 text-sm">
                <span>
                  <code className="num">{c.code}</code> <span className="text-ink-muted">· {PROMO_CHANNELS[c.channel]}</span>
                </span>
                <span>
                  <span className="num">{c.orders}</span> {c.orders === 1 ? "order" : "orders"} · <span className="num font-semibold">{money(c.revenueCents)}</span>
                </span>
              </div>
            ))}
          </Panel>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="label m-0 font-normal">By source</h2>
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
      </section>
    </>
  );
}
