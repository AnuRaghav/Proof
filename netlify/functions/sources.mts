// Track A owns this file. Where String looks, and what each source found, for Sources and Earnings.
import type { Config } from "@netlify/functions";
import type { CateringRequest, SourceKind, SourcesResponse, SourceStats } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems } from "../lib/store.mts";
import { isSandbox } from "../lib/string.mts";

const WINDOW_DAYS = 30;
const labels: Record<SourceKind, string> = {
  social_story: "Stories",
  social_post: "Social posts",
  forum: "Forums",
  web: "The web",
  yelp: "Yelp",
  direct: "Direct requests",
};

// GET /api/sources?business=…   counts over the last 30 days (found this week: last 7).
// To build (Track A): turning a source on or off, and revenue by week.
export default async (req: Request) => {
  await ensureSeed();
  const businessId = new URL(req.url).searchParams.get("business");
  if (!businessId) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });

  const now = Date.now();
  const since = (days: number) => now - days * 86_400_000;
  const [requests, orders, businesses] = await Promise.all([listItems("requests"), listItems("orders"), listItems("businesses")]);
  const inWindow = requests.filter((r) => Date.parse(r.foundAt) >= since(WINDOW_DAYS));
  const ours = orders.filter((o) => o.businessId === businessId && Date.parse(o.paidAt ?? o.eventAt) >= since(WINDOW_DAYS));

  const stats = (rs: CateringRequest[], kind?: SourceKind): SourceStats => {
    const mine = rs.map((r) => r.matches.find((m) => m.businessId === businessId)).filter((m) => m !== undefined);
    const won = ours.filter((o) => !kind || o.source === kind);
    return {
      found: rs.length,
      matched: mine.length,
      replied: mine.filter((m) => m.draft?.status === "sent").length,
      won: won.length,
      revenueCents: won.reduce((sum, o) => sum + o.totalCents, 0),
    };
  };

  const names = new Map(businesses.map((b) => [b.id, b.name]));
  const body: SourcesResponse = {
    windowDays: WINDOW_DAYS,
    sources: (Object.keys(labels) as SourceKind[]).map((kind) => {
      const rs = inWindow.filter((r) => r.source === kind);
      return { kind, label: labels[kind], on: true, foundThisWeek: rs.filter((r) => Date.parse(r.foundAt) >= since(7)).length, ...stats(rs, kind) };
    }),
    total: stats(inWindow),
    recent: [...requests]
      .sort((a, b) => b.foundAt.localeCompare(a.foundAt))
      .slice(0, 12)
      .map(({ matches, ...request }) => ({ request, matchedBusinesses: matches.map((m) => names.get(m.businessId) ?? m.businessId) })),
    sandbox: isSandbox() || requests.some((r) => r.sandbox),
  };
  return Response.json(body);
};

export const config: Config = { path: "/api/sources", method: "GET" };
