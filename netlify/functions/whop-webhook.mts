// Track C owns this file. Whop calls it when money moves on a business's orders.
// Register it in Whop (POST /api/v1/webhooks) at https://<site>/api/whop-webhook for these events:
//   payment.succeeded                 a buyer paid (whole order or deposit), or paid a balance invoice
//   refund.created, refund.updated    money went back to a buyer (from Proof or the Whop dashboard)
//   dispute.created, dispute.updated  the buyer's bank opened or moved a dispute
//   invoice.paid, invoice.past_due, invoice.voided   the balance invoice of a deposit order
// and put the ws_… secret Whop returns in WHOP_WEBHOOK_SECRET.
import type { Config } from "@netlify/functions";
import { runAll } from "../lib/autopilot.mts";
import { applyWhopEvent, verifyWebhook } from "../lib/whop.mts";

export default async (req: Request) => {
  const body = await req.text();
  if (!verifyWebhook(body, req.headers)) return new Response("Unverified webhook", { status: 401 });

  const event = JSON.parse(body);
  try {
    const did = await applyWhopEvent(event);
    console.log(`whop-webhook: ${event.type}: ${did}`);
    // A new paid order: Autopilot confirms it in the buyer's chat (a missed run is caught every 10 minutes).
    if (event.type === "payment.succeeded") await runAll().catch((e) => console.error("autopilot after payment:", e));
    return new Response("ok");
  } catch (e) {
    // 500 so Whop retries (for about 3 days). Every handler is safe to repeat.
    console.error(`whop-webhook: ${event.type} failed`, e);
    return new Response("failed", { status: 500 });
  }
};

export const config: Config = { path: "/api/whop-webhook", method: "POST" };
