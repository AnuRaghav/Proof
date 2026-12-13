// Track C owns this file. Payments through Whop, and recording a paid order.
// Whop API (checked 2026-12-12, docs.whop.com): POST /api/v1/checkout_configurations returns purchase_url;
// webhooks are signed Standard-Webhooks style (see verifyWebhook). Field names for the inline price
// are not fully confirmed in Whop's docs: test against WHOP_API_BASE=https://sandbox-api.whop.com/api/v1 first.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Business, CateringRequest, Draft, Order } from "./model.mts";
import { findDraft, getItem, listItems, putItem } from "./store.mts";

/** True when WHOP_API_KEY is missing, so checkouts go to the sandbox order page. */
export const isSandbox = () => !process.env.WHOP_API_KEY;

const apiBase = () => process.env.WHOP_API_BASE ?? "https://api.whop.com/api/v1";
const site = () => process.env.URL ?? "";

// shortcut: businesses without their own Whop account are paid into WHOP_COMPANY_ID (ours); drop it once each business connects Whop in Setup.
export const whopAccount = (business: Business) => business.whopCompanyId ?? process.env.WHOP_COMPANY_ID;

/** What the buyer is paying for; copied onto the Whop payment so the webhook can build the order. */
export type CheckoutMeta = { draftId: string; items: Order["items"]; fulfilment: Order["fulfilment"] };

/**
 * The checkout link for an approved draft, sent in the reply.
 * Always our own order page (#/o/<draft id>): the buyer adjusts quantities and chooses pickup or
 * delivery there, and only then goes to Whop (startWhopCheckout).
 */
export async function createCheckout(draft: Draft, _business: Business): Promise<{ url: string; sandbox: boolean }> {
  if (!draft.id) throw new Error("A draft needs an id before it can have a checkout");
  return { url: `${site()}/#/o/${draft.id}`, sandbox: isSandbox() };
}

/**
 * Create a one-time Whop checkout for the buyer's final order and return the URL to send them to.
 * Needs WHOP_API_KEY and the business's Whop account id (biz_…). WHOP_PRODUCT_ID is passed as the
 * product the one-time price hangs off, if Whop requires one.
 */
export async function startWhopCheckout(business: Business, totalCents: number, meta: CheckoutMeta): Promise<string> {
  const key = process.env.WHOP_API_KEY;
  if (!key) throw new Error("Whop isn't set up (no WHOP_API_KEY)");
  const accountId = whopAccount(business);
  if (!accountId) throw new Error(`${business.name} hasn't connected Whop yet`);
  const res = await fetch(`${apiBase()}/checkout_configurations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `${meta.draftId}-${totalCents}-${meta.fulfilment}` },
    body: JSON.stringify({
      account_id: accountId,
      variant: {
        ...(process.env.WHOP_PRODUCT_ID && { product_id: process.env.WHOP_PRODUCT_ID }),
        initial_price: totalCents / 100,
        billing_type: "one_time",
        currency: "usd",
      },
      metadata: { draftId: meta.draftId, fulfilment: meta.fulfilment, items: JSON.stringify(meta.items) },
      redirect_url: `${site()}/#/o/${meta.draftId}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.purchase_url) throw new Error(`Whop couldn't create the checkout (${res.status}${body?.message ? `: ${body.message}` : ""})`);
  return body.purchase_url as string;
}

/**
 * Check that a webhook really came from Whop. Whop signs `${webhook-id}.${webhook-timestamp}.${raw body}`
 * with HMAC-SHA256, keyed with the UTF-8 bytes of the whole ws_… secret (WHOP_WEBHOOK_SECRET); the
 * header is "v1,<base64>" (several may be space-separated). Rejects timestamps more than 5 minutes off.
 */
export function verifyWebhook(body: string, headers: Headers, now = Date.now(), secret = process.env.WHOP_WEBHOOK_SECRET): boolean {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !signatures) return false;
  if (!Number.isFinite(Number(timestamp)) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${id}.${timestamp}.${body}`).digest("base64"));
  return signatures.split(" ").some((sig) => {
    const [version, value] = sig.split(",");
    const given = Buffer.from(value ?? "");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** Prices the buyer's items from the menu. Throws a buyer-readable message if the order can't be taken. */
export function priceOrder(business: Business, items: Order["items"]): number {
  const kept = items.filter((i) => i.quantity > 0);
  if (kept.length === 0) throw new Error("Add at least one item.");
  const total = kept.reduce((sum, i) => {
    const item = business.menu.find((m) => m.id === i.menuItemId);
    if (!item) throw new Error("One of these items is no longer on the menu.");
    return sum + item.priceCents * i.quantity;
  }, 0);
  if (total < business.minOrderCents) throw new Error(`The minimum order is $${(business.minOrderCents / 100).toFixed(0)}.`);
  return total;
}

/**
 * Record a payment: creates the Order, marks the draft sent (the buyer clearly got the reply) and saves
 * an Outcome "paid". Idempotent on paymentId, because Whop delivers webhooks at least once.
 */
export async function recordPayment(p: { draftId: string; items: Order["items"]; fulfilment: Order["fulfilment"]; paymentId: string; whopUserId?: string; totalCents: number; paidAt?: string; sandbox: boolean }): Promise<Order> {
  const orderId = `ord-${p.paymentId}`;
  const existing = await getItem("orders", orderId);
  if (existing) return existing;

  const found = await findDraft(p.draftId);
  if (!found) throw new Error(`No draft ${p.draftId}`);
  const { request, match } = found;
  const paidAt = p.paidAt ?? new Date().toISOString();
  const order: Order = {
    id: orderId,
    requestId: request.id,
    businessId: match.businessId,
    items: p.items.filter((i) => i.quantity > 0),
    totalCents: p.totalCents,
    eventAt: request.wants.eventAt ?? paidAt,
    fulfilment: p.fulfilment,
    whopPaymentId: p.paymentId,
    ...(p.whopUserId && { whopUserId: p.whopUserId }),
    status: "paid",
    source: request.source,
    paidAt,
    ...(request.fromPage?.adId && { adId: request.fromPage.adId }),
    ...(p.sandbox && { sandbox: true }),
  };
  await putItem("orders", order);

  if (match.draft.status === "approved") {
    match.draft.status = "sent";
    await putItem("requests", request);
  }
  await putItem("outcomes", { id: `out-${orderId}`, requestId: request.id, businessId: match.businessId, source: request.source, result: "paid", totalCents: order.totalCents, at: paidAt, ...(p.sandbox && { sandbox: true }) });
  return order;
}

/** The order already paid for this draft, if any. */
export async function paidOrderFor(request: CateringRequest, businessId: string): Promise<Order | null> {
  return (await listItems("orders")).find((o) => o.requestId === request.id && o.businessId === businessId) ?? null;
}

/**
 * Sends the owner's message to the buyer of a paid order, in a Whop support chat between the business and them.
 * Only call it with text the owner wrote or approved: nothing reaches a buyer without the owner (CLAUDE.md).
 * Not yet tried against a live account: Whop's docs don't say whether the buyer must accept the chat first.
 */
export async function messageBuyer(business: Business, order: Order, text: string): Promise<void> {
  const key = process.env.WHOP_API_KEY;
  const accountId = whopAccount(business);
  if (!key || !accountId || !order.whopUserId) throw new Error("This buyer can't be messaged through Whop.");
  const call = async (path: string, body: unknown) => {
    const res = await fetch(`${apiBase()}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Whop ${path} answered ${res.status}${json?.error?.message ? `: ${json.error.message}` : ""}`);
    return json;
  };
  // Whop returns the existing chat when one is already open with this buyer, so this is safe to repeat.
  const channel = await call("/channels", { kind: "support", account_id: accountId, customer_user_id: order.whopUserId });
  await call("/messages", { channel_id: channel.id, content: text });
}

// ---- Buyer chats, shown in the app with Whop's own chat element (@whop/elements-react) ----

async function whopApi<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Whop ${path.split("?")[0]} answered ${res.status}${json?.error?.message ? `: ${json.error.message}` : ""}`);
  return json as T;
}

export type BuyerChat = { channelId: string; customerUserId?: string; lastMessageAt?: string; awaitingReply: boolean };

/**
 * A short-lived token for the business owner to read and answer their support chats in the embedded element,
 * plus the list of chats (Whop's channel list element doesn't show support chats to staff).
 * Null when Whop isn't set up, so the app shows its sandbox state.
 * shortcut: the token is minted for the Whop account's owner and the app has no sign-in yet, so anyone who opens the
 * app can read these chats; put the app behind the owner's login before real buyers write in.
 */
export async function buyerChats(business: Business): Promise<{ token: string; accountId: string; chats: BuyerChat[] } | null> {
  const accountId = whopAccount(business);
  if (isSandbox() || !accountId) return null;
  const company = await whopApi<{ owner_user: { id: string } }>(`/companies/${accountId}`);
  const [{ token }, list] = await Promise.all([
    whopApi<{ token: string }>("/access_tokens", {
      account_id: accountId,
      user_id: company.owner_user.id,
      scoped_actions: ["support_chat:read", "support_chat:message:create"],
    }),
    whopApi<{ data: { id: string; last_message_at?: string | null; support?: { customer_user_id?: string; awaiting_reply?: boolean } | null }[] }>(
      `/channels?kind=support&account_id=${accountId}&support_role=staff&order=last_message_at&direction=desc&first=50`,
    ),
  ]);
  return {
    token,
    accountId,
    chats: list.data.map((c) => ({
      channelId: c.id,
      customerUserId: c.support?.customer_user_id,
      lastMessageAt: c.last_message_at ?? undefined,
      awaitingReply: Boolean(c.support?.awaiting_reply),
    })),
  };
}

/** Opens (or returns the open) support chat with a paid order's buyer. Sends nothing: the owner writes in it. */
export async function openBuyerChat(business: Business, order: Order): Promise<string> {
  const accountId = whopAccount(business);
  if (isSandbox() || !accountId || !order.whopUserId) throw new Error("This buyer can't be messaged through Whop.");
  const channel = await whopApi<{ id: string }>("/channels", { kind: "support", account_id: accountId, customer_user_id: order.whopUserId });
  return channel.id;
}
