// Advertising (docs/feature-advertising.md). Zach owns this file. The business's own order page (#/b/<id>),
// where ads send buyers. Starting an order makes a "direct" request with the buyer's order, then the buyer
// pays on the usual order page (#/o/<draftId>, checkout.mts), so payment and Orders work as for replies.
import { createHash, randomUUID } from "node:crypto";
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { CateringRequest, ShopOrder, ShopView } from "../lib/model.mts";
import { ensureSeed, nyTime } from "../lib/seed.mts";
import { getItem, putItem } from "../lib/store.mts";
import { isSandbox, priceOrder } from "../lib/whop.mts";

const ShopOrderSchema = z.object({
  businessId: z.string().min(1),
  adId: z.string().min(1).optional(),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  eventTime: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time"),
  headcount: z.number().int().min(1).max(5000).optional(),
  items: z.array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(0).max(500) })).max(50),
}) satisfies z.ZodType<ShopOrder>;

// GET  /api/shop?business=…&ad=…   → ShopView
// POST /api/shop  body: ShopOrder   → { draftId }   (then open #/o/<draftId> to pay)
export default async (req: Request) => {
  await ensureSeed();

  if (req.method === "GET") {
    const params = new URL(req.url).searchParams;
    const business = await getItem("businesses", params.get("business") ?? "");
    if (!business) return Response.json({ error: "This order page isn't active." }, { status: 404 });
    const adId = params.get("ad");
    const ad = adId ? await getItem("ads", adId) : null;
    const { id, name, location, deliveryRadiusMiles, minOrderCents, minNoticeHours, blockedDates, menu, sandbox } = business;
    const view: ShopView = {
      business: { id, name, location, deliveryRadiusMiles, minOrderCents, minNoticeHours, blockedDates, menu, sandbox },
      ...(ad && ad.businessId === id && { suggested: ad.items }),
      sandbox: sandbox || isSandbox(),
    };
    return Response.json(view);
  }

  const parsed = ShopOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
  const o = parsed.data;
  const business = await getItem("businesses", o.businessId);
  if (!business) return Response.json({ error: "This order page isn't active." }, { status: 404 });

  let totalCents: number;
  try {
    totalCents = priceOrder(business, o.items);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  const eventAt = nyTime(o.eventDate, o.eventTime);
  const hoursAhead = (Date.parse(eventAt) - Date.now()) / 3_600_000;
  if (hoursAhead < business.minNoticeHours)
    return Response.json({ error: `${business.name} needs ${business.minNoticeHours / 24 >= 1 && business.minNoticeHours % 24 === 0 ? `${business.minNoticeHours / 24} days'` : `${business.minNoticeHours} hours'`} notice. Pick a later date.` }, { status: 400 });
  if (business.blockedDates.includes(o.eventDate)) return Response.json({ error: `${business.name} isn't taking catering on that date. Pick another.` }, { status: 400 });

  const ad = o.adId ? await getItem("ads", o.adId) : null;
  const adId = ad?.businessId === business.id ? ad.id : undefined;
  const now = new Date().toISOString();
  const key = randomUUID();
  const draftId = `d-${createHash("sha256").update(key).digest("hex").slice(0, 16)}`;
  const items = o.items.filter((i) => i.quantity > 0);
  const request: CateringRequest = {
    id: `req-page-${key.slice(0, 12)}`,
    source: "direct",
    url: `${process.env.URL ?? new URL(req.url).origin}/#/b/${business.id}`,
    postedAt: now,
    foundAt: now,
    text: adId ? `Ordered from ${business.name}'s ${ad!.platform} ad.` : `Ordered from ${business.name}'s order page.`,
    wants: { eventAt, ...(o.headcount && { headcount: o.headcount }), diets: [] },
    score: 1,
    status: "matched",
    // The buyer chose this order themselves, so it's ready to pay: no reply goes out for the owner to approve.
    matches: [{ businessId: business.id, score: 1, reasons: [adId ? `came from your ${ad!.platform} ad` : "ordered from your page"], draft: { id: draftId, message: "", items, totalCents, status: "approved", decidedAt: now, paymentUrl: `/#/o/${draftId}` } }],
    fromPage: adId ? { adId } : {},
    ...((business.sandbox || isSandbox()) && { sandbox: true }),
  };
  await putItem("requests", request);
  return Response.json({ draftId });
};

export const config: Config = { path: "/api/shop", method: ["GET", "POST"] };
