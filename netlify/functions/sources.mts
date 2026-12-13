// Track A owns this file. Where String looks, and what each source found, for Sources and Earnings.
import type { Config } from "@netlify/functions";
import { lastRuns, sourcesToSearch } from "../lib/finder.mts";
import { ownedBusiness } from "../lib/auth.mts";
import type { CateringRequest, Order, SourceKind, SourcesResponse, SourceStats } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems } from "../lib/store.mts";
import { SOURCES, isSandbox } from "../lib/string.mts";

const WINDOW_DAYS = 30;
const DAY = 86_400_000;
const labels: Record<SourceKind, string> = {
  social_story: "Stories",
  social_post: "Social posts",
  forum: "Forums",
  web: "The web",
  yelp: "Yelp",
  direct: "Direct requests",
};

/** Monday (YYYY-MM-DD, New York) of the week containing `iso`. */
const weekStart = (iso: string) => {
  const d = new Date(`${new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

// GET  /api/sources?business=…   counts over the last 30 days (found this week: last 7).
// POST /api/sources               starts a search run now ("Search now"); answers 202.
export default async (req: Request) => {
  await ensureSeed();

  if (req.method === "POST") {
    const site = process.env.URL ?? new URL(req.url).origin;
    // Netlify answers a background call with 202 at once; local dev runs it inline, so don't wait past 3s.
    const started = fetch(`${site}/.netlify/functions/search-background`, { method: "POST", body: "{}" }).catch((e: Error) => e);
    const res = await Promise.race([started, new Promise<"running">((r) => setTimeout(() => r("running"), 3_000))]);
    if (res instanceof Error || (res !== "running" && !res.ok)) return Response.json({ error: "Couldn't start a search. Try again in a moment." }, { status: 502 });
    return Response.json({ started: sourcesToSearch() }, { status: 202 });
  }

  const owned = await ownedBusiness(req, new URL(req.url).searchParams.get("business"));
  if (owned instanceof Response) return owned;
  const businessId = owned.id;

  const now = Date.now();
  const since = (days: number) => now - days * DAY;
  const [requests, orders, businesses, runs] = await Promise.all([listItems("requests"), listItems("orders"), listItems("businesses"), lastRuns()]);
  // Orders started on a business's own page aren't finds; paid ones count as orders (source "direct").
  const finds = requests.filter((r) => !r.fromPage);
  const inWindow = finds.filter((r) => Date.parse(r.foundAt) >= since(WINDOW_DAYS));
  const inRange = orders.filter((o) => o.businessId === businessId && Date.parse(o.paidAt ?? o.eventAt) >= since(WINDOW_DAYS));
  const ours = inRange.filter((o) => o.status !== "refunded");
  // An order's revenue is its value less any refund (a deposit order counts in full: the balance is billed later).
  const value = (o: Order) => Math.max(0, o.totalCents - (o.refundedCents ?? 0));

  const stats = (rs: CateringRequest[], kind?: SourceKind): SourceStats => {
    const mine = rs.map((r) => r.matches.find((m) => m.businessId === businessId)).filter((m) => m !== undefined);
    const won = ours.filter((o) => !kind || o.source === kind);
    return {
      found: rs.length,
      matched: mine.length,
      replied: mine.filter((m) => m.draft?.status === "sent").length,
      won: won.length,
      revenueCents: won.reduce((sum, o) => sum + value(o), 0),
    };
  };

  // Every week in the window, oldest first, including empty ones.
  const weeks = new Map<string, { orders: number; revenueCents: number }>();
  for (let t = since(WINDOW_DAYS); t <= now; t += 7 * DAY) weeks.set(weekStart(new Date(t).toISOString()), { orders: 0, revenueCents: 0 });
  weeks.set(weekStart(new Date(now).toISOString()), weeks.get(weekStart(new Date(now).toISOString())) ?? { orders: 0, revenueCents: 0 });
  for (const o of ours) {
    const w = weeks.get(weekStart(o.paidAt ?? o.eventAt));
    if (w) { w.orders++; w.revenueCents += value(o); }
  }

  const names = new Map(businesses.map((b) => [b.id, b.name]));
  const body: SourcesResponse = {
    windowDays: WINDOW_DAYS,
    sources: (Object.keys(labels) as SourceKind[]).map((kind) => {
      const rs = inWindow.filter((r) => r.source === kind);
      return {
        kind,
        label: labels[kind],
        on: SOURCES[kind].on,
        note: SOURCES[kind].note,
        // A sandbox run is stale once String is live (and the other way round).
        ...(runs[kind] && runs[kind].sandbox === isSandbox() && { lastRun: runs[kind] }),
        foundThisWeek: rs.filter((r) => Date.parse(r.foundAt) >= since(7)).length,
        ...stats(rs, kind),
      };
    }),
    total: stats(inWindow),
    recent: [...finds]
      .sort((a, b) => b.foundAt.localeCompare(a.foundAt))
      .slice(0, 15)
      .map(({ matches, ...request }) => ({ request, matchedBusinesses: matches.map((m) => names.get(m.businessId) ?? m.businessId) })),
    revenueByWeek: [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([weekStart, w]) => ({ weekStart, ...w })),
    // Whop's published domestic card rate, 2.7% + $0.30 per payment (docs.whop.com/fees, 2026-12-12).
    estimatedFeesCents: ours.reduce((sum, o) => sum + Math.round(o.totalCents * 0.027) + 30 * (o.deposit ? 2 : 1), 0),
    refundedCents: inRange.reduce((sum, o) => sum + (o.refundedCents ?? 0), 0),
    byCode: (owned.promoCodes ?? []).map((p) => {
      const used = ours.filter((o) => o.promo?.code === p.code);
      return { channel: p.channel, code: p.code, orders: used.length, revenueCents: used.reduce((sum, o) => sum + value(o), 0) };
    }),
    sandbox: isSandbox() || requests.some((r) => r.sandbox),
  };
  return Response.json(body);
};

export const config: Config = { path: "/api/sources", method: ["GET", "POST"] };
