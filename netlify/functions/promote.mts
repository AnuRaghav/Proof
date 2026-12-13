// Advertising (docs/feature-advertising.md). Zach owns this file. The owner's ads, and their decisions.
// Nothing is posted from here: "approve" readies the ad, the owner posts it themselves, then "posted".
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { Ad, AdDecision, AdsResponse } from "../lib/model.mts";
import { orderUrlFor } from "../lib/promote.mts";
import { planWeekFor } from "../lib/promote-run.mts";
import { ensureSeed } from "../lib/seed.mts";
import { getItem, listItems, putItem } from "../lib/store.mts";

const DAY = 86_400_000;
const DecisionSchema = z.union([
  z.object({ businessId: z.string().min(1), action: z.literal("plan") }),
  z.object({ businessId: z.string().min(1), adId: z.string().min(1), action: z.enum(["approve", "skip", "posted"]), postUrl: z.string().url().optional() }),
  z.object({ businessId: z.string().min(1), adId: z.string().min(1), action: z.literal("edit"), text: z.string().trim().min(1).max(2200) }),
]) satisfies z.ZodType<AdDecision>;

const siteOf = (req: Request) => process.env.URL ?? new URL(req.url).origin;

async function view(businessId: string, site: string, sandbox: boolean): Promise<AdsResponse> {
  const since = Date.now() - 30 * DAY;
  const ads = (await listItems("ads"))
    .filter((a) => a.businessId === businessId)
    .sort((a, b) => b.weekOf.localeCompare(a.weekOf) || a.createdAt.localeCompare(b.createdAt));
  const fromAds = (await listItems("orders")).filter((o) => o.businessId === businessId && o.adId && o.status !== "refunded" && Date.parse(o.paidAt ?? o.eventAt) >= since);
  return {
    ads,
    orderPageUrl: orderUrlFor(site, businessId),
    results: {
      posted: ads.filter((a) => a.status === "posted" && a.postedAt && Date.parse(a.postedAt) >= since).length,
      orders: fromAds.length,
      revenueCents: fromAds.reduce((s, o) => s + o.totalCents, 0),
    },
    sandbox,
  };
}

// GET  /api/promote?business=…   → AdsResponse
// POST /api/promote  body: AdDecision → AdsResponse
//   plan:    draft this week's ads now (the weekly run does it on Mondays)
//   approve: drafted → approved (ready to copy and post)     skip: drafted or approved → skipped
//   edit:    new text for a drafted ad                       posted: approved → posted, after the owner posts it
export default async (req: Request) => {
  await ensureSeed();
  const site = siteOf(req);

  if (req.method === "GET") {
    const businessId = new URL(req.url).searchParams.get("business");
    if (!businessId) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });
    const business = await getItem("businesses", businessId);
    if (!business) return Response.json({ error: "No such business" }, { status: 404 });
    return Response.json(await view(businessId, site, business.sandbox));
  }

  const parsed = DecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });
  const d = parsed.data;
  const business = await getItem("businesses", d.businessId);
  if (!business) return Response.json({ error: "No such business" }, { status: 404 });

  if (d.action === "plan") {
    await planWeekFor(business, site);
    return Response.json(await view(business.id, site, business.sandbox));
  }

  const ad = await getItem("ads", d.adId);
  if (!ad || ad.businessId !== business.id) return Response.json({ error: "No such ad for this business" }, { status: 404 });
  const refuse = (why: string) => Response.json({ error: why }, { status: 409 });
  const now = new Date().toISOString();
  let next: Ad;
  if (d.action === "edit") {
    if (ad.status !== "drafted") return refuse("Only a draft can be edited");
    next = { ...ad, text: d.text };
  } else if (d.action === "approve") {
    if (ad.status !== "drafted") return refuse(`This ad is already ${ad.status}`);
    next = { ...ad, status: "approved", decidedAt: now };
  } else if (d.action === "skip") {
    if (ad.status === "posted" || ad.status === "skipped") return refuse(`This ad is already ${ad.status}`);
    next = { ...ad, status: "skipped", decidedAt: now };
  } else {
    if (ad.status !== "approved") return refuse("Approve the ad before marking it posted");
    next = { ...ad, status: "posted", postedAt: now, ...(d.postUrl && { postUrl: d.postUrl }) };
  }
  await putItem("ads", next);
  return Response.json(await view(business.id, site, business.sandbox));
};

export const config: Config = { path: "/api/promote", method: ["GET", "POST"] };
