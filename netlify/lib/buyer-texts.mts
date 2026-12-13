// Texts to a buyer who asked for them at checkout: the order confirmation with their private chat link, and a
// nudge when the shop writes to them. Order updates only, never marketing; STOP is handled by Twilio.
import type { Business, Order } from "./model.mts";
import { buyerKey } from "./buyer.mts";
import { canSend, sendText } from "./sms.mts";
import { getItem, putItem } from "./store.mts";

/** At most one "new message" text per order in this window, so a back-and-forth doesn't flood them. */
const NUDGE_GAP_MS = 10 * 60_000;

/** The buyer's private link to their order and its chat (the one Whop sends them back to after paying). */
export async function buyerLink(order: Order): Promise<string | null> {
  const request = await getItem("requests", order.requestId);
  const draftId = request?.matches.find((m) => m.businessId === order.businessId)?.draft?.id;
  if (!draftId) return null;
  return `${process.env.URL ?? ""}/#/o/${draftId}?k=${buyerKey(draftId, Boolean(order.sandbox))}`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });

/** Texts the buyer about their order. Never throws: a missed text mustn't break a payment or a message. */
export async function textBuyer(order: Order, business: Business, kind: "confirmed" | "message"): Promise<boolean> {
  if (!order.buyerPhone || !canSend()) return false;
  if (kind === "message" && order.buyerTextedAt && Date.now() - Date.parse(order.buyerTextedAt) < NUDGE_GAP_MS) return false;
  const link = await buyerLink(order);
  if (!link) return false;
  const demo = order.sandbox ? " (demo order)" : "";
  const body =
    kind === "confirmed"
      ? `${business.name}: your catering order for ${day(order.eventAt)} is confirmed${demo}. See it and message the shop: ${link} Reply STOP to stop these texts.`
      : `${business.name} sent you a message about your order${demo}. Read and reply: ${link}`;
  try {
    await sendText(order.buyerPhone, body);
    await putItem("orders", { ...order, buyerTextedAt: new Date().toISOString() });
    return true;
  } catch (e) {
    console.error(`buyer text (${kind}) failed for ${order.id}:`, e);
    return false;
  }
}
