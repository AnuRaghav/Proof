// Track C owns this file. Data for the public order page (#/o/<draftId>).
import type { Config } from "@netlify/functions";
import type { CheckoutView } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { findDraft, getItem } from "../lib/store.mts";

// GET /api/checkout?draft=…  →  CheckoutView. Only approved or sent drafts: a buyer never sees an unapproved offer.
// To build (Track C): POST to start a Whop checkout with the buyer's edited quantities and pickup/delivery,
// and a sandbox "Pay" that creates the order the way whop-webhook.mts will.
export default async (req: Request) => {
  await ensureSeed();
  const draftId = new URL(req.url).searchParams.get("draft");
  if (!draftId) return Response.json({ error: "Say which order: ?draft=" }, { status: 400 });

  const found = await findDraft(draftId);
  if (!found || !["approved", "sent"].includes(found.match.draft.status))
    return Response.json({ error: "This order link isn't active." }, { status: 404 });
  const business = await getItem("businesses", found.match.businessId);
  if (!business) return Response.json({ error: "This order link isn't active." }, { status: 404 });

  const { id, name, location, deliveryRadiusMiles, minOrderCents, menu, sandbox } = business;
  const { items, totalCents, status, paymentUrl } = found.match.draft;
  const view: CheckoutView = {
    draftId,
    business: { id, name, location, deliveryRadiusMiles, minOrderCents, menu, sandbox },
    request: { eventAt: found.request.wants.eventAt, headcount: found.request.wants.headcount, place: found.request.wants.place },
    draft: { items, totalCents, status, paymentUrl },
    sandbox: sandbox || Boolean(found.request.sandbox),
  };
  return Response.json(view);
};

export const config: Config = { path: "/api/checkout", method: "GET" };
