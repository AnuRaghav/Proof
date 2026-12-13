// Track C owns this file. The public order page (#/o/<draftId>): its data, and starting payment.
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { CheckoutRequest, CheckoutStart, CheckoutView } from "../lib/model.mts";
import { sessionUser } from "../lib/auth.mts";
import { buyerKey } from "../lib/buyer.mts";
import { normalizePhone } from "../lib/sms.mts";
import { runAutopilot } from "../lib/autopilot.mts";
import { ensureSeed } from "../lib/seed.mts";
import { depositFor, findPromo } from "../lib/offers.mts";
import { findDraft, getItem } from "../lib/store.mts";
import { isSandbox, paidOrderFor, priceOrder, recordPayment, startWhopCheckout, whopAccount } from "../lib/whop.mts";

const CheckoutRequestSchema = z.object({
  draftId: z.string().min(1),
  items: z.array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(0).max(500) })).max(50),
  fulfilment: z.enum(["pickup", "delivery"]),
  sandboxPay: z.boolean().optional(),
  promoCode: z.string().trim().max(40).optional(),
  buyerPhone: z.string().trim().max(30).optional(),
}) satisfies z.ZodType<CheckoutRequest>;

const inactive = () => Response.json({ error: "This order link isn't active." }, { status: 404 });

// Only approved or sent drafts are visible: a buyer never sees an offer the owner hasn't approved.
async function load(draftId: string) {
  const found = await findDraft(draftId);
  if (!found || !["approved", "sent"].includes(found.match.draft.status)) return null;
  const business = await getItem("businesses", found.match.businessId);
  return business ? { ...found, business } : null;
}

// GET  /api/checkout?draft=…   → CheckoutView
// POST /api/checkout  body: CheckoutRequest → CheckoutStart
//   Whop set up (WHOP_API_KEY and the business's Whop id): returns the Whop checkout url.
//   Sandbox (sandbox business or no WHOP_API_KEY) with sandboxPay: records the payment now and returns the order id.
export default async (req: Request) => {
  await ensureSeed();

  if (req.method === "GET") {
    const draftId = new URL(req.url).searchParams.get("draft");
    if (!draftId) return Response.json({ error: "Say which order: ?draft=" }, { status: 400 });
    const found = await load(draftId);
    if (!found) return inactive();
    const { request, match, business } = found;
    const { id, name, location, deliveryRadiusMiles, minOrderCents, menu, sandbox, deposit } = business;
    const { items, totalCents, status, paymentUrl } = match.draft;
    const paid = await paidOrderFor(request, business.id);
    const sandboxed = sandbox || Boolean(request.sandbox) || isSandbox();
    const view: CheckoutView = {
      draftId,
      business: { id, name, location, deliveryRadiusMiles, minOrderCents, menu, sandbox, ...(deposit && { deposit }) },
      request: { eventAt: request.wants.eventAt, headcount: request.wants.headcount, place: request.wants.place },
      draft: { items, totalCents, status, paymentUrl },
      sandbox: sandboxed,
      canPay: sandboxed || Boolean(whopAccount(business)),
      ...(paid && {
        paid: {
          orderId: paid.id,
          totalCents: paid.totalCents,
          fulfilment: paid.fulfilment,
          ...(paid.deposit && { depositCents: paid.deposit.cents, balanceCents: paid.deposit.balance.status === "paid" ? 0 : paid.deposit.balance.cents }),
          ...(paid.promo && { promoCode: paid.promo.code }),
        },
      }),
    };
    return Response.json(view);
  }

  const parsed = CheckoutRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
  const { draftId, items, fulfilment, sandboxPay, promoCode } = parsed.data;
  const buyerPhone = parsed.data.buyerPhone ? normalizePhone(parsed.data.buyerPhone) : undefined;
  const buyerUserId = sessionUser(req)?.id;
  if (buyerPhone === null) return Response.json({ error: "That phone number doesn't look right. Use a US number or start with + and the country code." }, { status: 400 });
  const found = await load(draftId);
  if (!found) return inactive();
  const { request, business } = found;
  if (await paidOrderFor(request, business.id)) return Response.json({ error: "This order is already paid." }, { status: 409 });

  let totalCents: number;
  try {
    totalCents = priceOrder(business, items);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }

  // Big orders pay a deposit now; the owner bills the rest later with a Whop invoice.
  const deposit = depositFor(business, totalCents);
  const sandboxed = business.sandbox || Boolean(request.sandbox) || isSandbox();
  if (sandboxed) {
    if (!sandboxPay) return Response.json({ error: "This is a sandbox order: use Pay (sandbox)." }, { status: 400 });
    // Stands in for Whop's checkout, which applies the code live: the discount comes off what's paid now.
    const promo = promoCode ? findPromo(business, { code: promoCode }) : undefined;
    if (promoCode && !promo) return Response.json({ error: `${promoCode} isn't a code ${business.name} offers.` }, { status: 400 });
    const due = deposit?.cents ?? totalCents;
    const charged = promo ? due - Math.round((due * promo.percentOff) / 100) : due;
    const order = await recordPayment({
      draftId, items, fulfilment, paymentId: `sandbox_${draftId}_${Date.now()}`, totalCents: charged,
      ...(deposit && { orderTotalCents: totalCents - (due - charged) }),
      ...(promo && { promo: { code: promo.code } }),
      ...(buyerPhone && { buyerPhone }),
      ...(buyerUserId && { buyerUserId }),
      sandbox: true,
    });
    // Autopilot confirms the order in the buyer's chat straight away, when it's on.
    await runAutopilot(business).catch((e) => console.error("autopilot after payment:", e));
    return Response.json({ orderId: order.id, totalCents, sandbox: true, buyerKey: buyerKey(draftId, true), ...(deposit && { dueNowCents: charged }) } satisfies CheckoutStart);
  }

  try {
    const url = await startWhopCheckout(business, deposit?.cents ?? totalCents, { draftId, items, fulfilment, ...(deposit && { orderTotalCents: totalCents }), ...(buyerPhone && { buyerPhone }), ...(buyerUserId && { buyerUserId }) });
    return Response.json({ url, totalCents, sandbox: false, ...(deposit && { dueNowCents: deposit.cents }) } satisfies CheckoutStart);
  } catch (e) {
    console.error("checkout:", e);
    return Response.json({ error: `Payment couldn't start. ${(e as Error).message}` }, { status: 502 });
  }
};

export const config: Config = { path: "/api/checkout", method: ["GET", "POST"] };
