// Track C owns this file. Whop calls it when a buyer pays.
// Register it in Whop (POST /api/v1/webhooks, event payment.succeeded) at https://<site>/api/whop-webhook,
// and put the ws_… secret Whop returns in WHOP_WEBHOOK_SECRET.
import type { Config } from "@netlify/functions";
import { recordPayment, verifyWebhook } from "../lib/whop.mts";

export default async (req: Request) => {
  const body = await req.text();
  if (!verifyWebhook(body, req.headers)) return new Response("Unverified webhook", { status: 401 });

  const event = JSON.parse(body);
  if (event.type !== "payment.succeeded") return new Response("ignored");

  const payment = event.data ?? {};
  const meta = payment.metadata ?? {};
  if (!meta.draftId) {
    console.warn(`whop-webhook: payment ${payment.id} has no draftId, not ours`);
    return new Response("ignored");
  }
  try {
    const items = typeof meta.items === "string" ? JSON.parse(meta.items) : meta.items;
    // total.amount is a string in dollars, e.g. "291.00".
    const totalCents = Math.round(Number(payment.total?.amount ?? 0) * 100);
    await recordPayment({
      draftId: meta.draftId,
      items,
      fulfilment: meta.fulfilment === "delivery" ? "delivery" : "pickup",
      paymentId: payment.id,
      whopUserId: payment.user?.id ?? undefined,
      totalCents,
      paidAt: event.timestamp,
      sandbox: false,
    });
    return new Response("ok");
  } catch (e) {
    // 500 so Whop retries (for about 3 days).
    console.error("whop-webhook:", e);
    return new Response("failed", { status: 500 });
  }
};

export const config: Config = { path: "/api/whop-webhook", method: "POST" };
