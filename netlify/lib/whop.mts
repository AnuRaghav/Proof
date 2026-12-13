// Track C owns this file. Payments through Whop, and recording a paid order.
// Whop API (checked 2026-12-12, docs.whop.com): POST /api/v1/checkout_configurations returns purchase_url;
// webhooks are signed Standard-Webhooks style (see verifyWebhook). Field names for the inline price
// are not fully confirmed in Whop's docs: test against WHOP_API_BASE=https://sandbox-api.whop.com/api/v1 first.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Business, CateringRequest, Dispute, Draft, Lead, LeadEmail, Order, PromoCode } from "./model.mts";
import { findPromo, paidCents, planPromoCodes } from "./offers.mts";
import { findDraft, getItem, listItems, putItem } from "./store.mts";
import { buyerKey } from "./buyer.mts";
import { textBuyer } from "./buyer-texts.mts";

/** True when WHOP_API_KEY is missing, so checkouts go to the sandbox order page. */
export const isSandbox = () => !process.env.WHOP_API_KEY;

const apiBase = () => process.env.WHOP_API_BASE ?? "https://api.whop.com/api/v1";
const site = () => process.env.URL ?? "";

// shortcut: businesses without their own Whop account are paid into WHOP_COMPANY_ID (ours); drop it once each business connects Whop in Setup.
export const whopAccount = (business: Business) => business.whopCompanyId ?? process.env.WHOP_COMPANY_ID;

/** What the buyer is paying for; copied onto the Whop payment so the webhook can build the order. */
export type CheckoutMeta = {
  draftId: string;
  items: Order["items"];
  fulfilment: Order["fulfilment"];
  /** Set when the charge is a deposit: the whole order's value, so the webhook knows the balance. */
  orderTotalCents?: number;
  /** The buyer's phone for order texts, if they gave one. */
  buyerPhone?: string;
  /** The Whop user signed in to Proof when they ordered. */
  buyerUserId?: string;
};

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
 * Create a one-time Whop checkout for the buyer's order and return the URL to send them to.
 * chargeCents is what the buyer pays now: the whole order, or the deposit when meta.orderTotalCents is set.
 * Needs WHOP_API_KEY and the business's Whop account id (biz_…). WHOP_PRODUCT_ID is passed as the
 * product the one-time price hangs off, if Whop requires one. Buyers type a first-order code on Whop's checkout.
 */
export async function startWhopCheckout(business: Business, chargeCents: number, meta: CheckoutMeta): Promise<string> {
  const key = process.env.WHOP_API_KEY;
  if (!key) throw new Error("Whop isn't set up (no WHOP_API_KEY)");
  const accountId = whopAccount(business);
  if (!accountId) throw new Error(`${business.name} hasn't connected Whop yet`);
  const deposit = meta.orderTotalCents !== undefined && meta.orderTotalCents > chargeCents;
  const res = await fetch(`${apiBase()}/checkout_configurations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `${meta.draftId}-${chargeCents}-${meta.fulfilment}` },
    body: JSON.stringify({
      account_id: accountId,
      variant: {
        ...(process.env.WHOP_PRODUCT_ID && { product_id: process.env.WHOP_PRODUCT_ID }),
        initial_price: chargeCents / 100,
        billing_type: "one_time",
        currency: "usd",
        title: (deposit ? `Deposit: catering from ${business.name}` : `Catering from ${business.name}`).slice(0, 80),
      },
      metadata: {
        draftId: meta.draftId,
        fulfilment: meta.fulfilment,
        items: JSON.stringify(meta.items),
        ...(meta.buyerPhone && { buyerPhone: meta.buyerPhone }),
        ...(meta.buyerUserId && { buyerUserId: meta.buyerUserId }),
        ...(deposit && { kind: "deposit", orderTotalCents: String(meta.orderTotalCents) }),
      },
      // Back to the order page with the buyer's private chat key (netlify/lib/buyer.mts).
      redirect_url: `${site()}/#/o/${meta.draftId}?k=${buyerKey(meta.draftId, false)}`,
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

export type PaymentRecord = {
  draftId: string;
  items: Order["items"];
  fulfilment: Order["fulfilment"];
  paymentId: string;
  whopUserId?: string;
  whopMemberId?: string;
  whopPaymentMethodId?: string;
  /** What this payment charged (after any first-order code). */
  totalCents: number;
  /** Set when this payment was a deposit: the whole order's value. */
  orderTotalCents?: number;
  buyerPhone?: string;
  buyerUserId?: string;
  /** The code the buyer used: Whop's promo id (live) or the code as typed (sandbox). */
  promo?: { whopId?: string | null; code?: string | null };
  paidAt?: string;
  sandbox: boolean;
};

/**
 * Record a payment: creates the Order, marks the draft sent (the buyer clearly got the reply) and saves
 * an Outcome "paid". Idempotent on paymentId, because Whop delivers webhooks at least once.
 */
export async function recordPayment(p: PaymentRecord): Promise<Order> {
  const orderId = `ord-${p.paymentId}`;
  const existing = await getItem("orders", orderId);
  if (existing) return existing;

  const found = await findDraft(p.draftId);
  if (!found) throw new Error(`No draft ${p.draftId}`);
  const { request, match } = found;
  const business = await getItem("businesses", match.businessId);
  const paidAt = p.paidAt ?? new Date().toISOString();
  const deposit = p.orderTotalCents !== undefined && p.orderTotalCents > p.totalCents;
  const promo = business && p.promo ? findPromo(business, p.promo) : undefined;
  const order: Order = {
    id: orderId,
    requestId: request.id,
    businessId: match.businessId,
    items: p.items.filter((i) => i.quantity > 0),
    totalCents: deposit ? p.orderTotalCents! : p.totalCents,
    eventAt: request.wants.eventAt ?? paidAt,
    fulfilment: p.fulfilment,
    whopPaymentId: p.paymentId,
    ...(p.whopUserId && { whopUserId: p.whopUserId }),
    ...(p.buyerPhone && { buyerPhone: p.buyerPhone }),
    ...((p.buyerUserId ?? p.whopUserId) && { buyerUserId: p.buyerUserId ?? p.whopUserId }),
    ...(p.whopMemberId && { whopMemberId: p.whopMemberId }),
    ...(p.whopPaymentMethodId && { whopPaymentMethodId: p.whopPaymentMethodId }),
    status: "paid",
    source: request.source,
    paidAt,
    ...(deposit && { deposit: { cents: p.totalCents, balance: { cents: p.orderTotalCents! - p.totalCents, status: "due" as const, dueAt: request.wants.eventAt } } }),
    ...(promo && { promo: { code: promo.code, channel: promo.channel } }),
    ...(request.fromPage?.adId && { adId: request.fromPage.adId }),
    ...(p.sandbox && { sandbox: true }),
  };
  await putItem("orders", order);

  if (match.draft.status === "approved") {
    match.draft.status = "sent";
    await putItem("requests", request);
  }
  await putItem("outcomes", { id: `out-${orderId}`, requestId: request.id, businessId: match.businessId, source: request.source, result: "paid", totalCents: order.totalCents, at: paidAt, ...(p.sandbox && { sandbox: true }) });
  // Once per order (this point is only reached for a new one): the buyer's confirmation with their chat link.
  if (business && order.buyerPhone) await textBuyer(order, business, "confirmed");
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

/** One call to Whop's API with the server's key: GET without a body, POST with one. */
export async function whopApi<T>(path: string, body?: unknown, opts: { idempotencyKey?: string } = {}): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHOP_API_KEY}`,
      "Content-Type": "application/json",
      ...(opts.idempotencyKey && { "Idempotency-Key": opts.idempotencyKey }),
    },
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
 * The token is for the Whop user signed in to Proof (Sign in with Whop). Until sign-in is turned on, it falls back to
 * the Whop account's owner, so anyone who opens the app can read these chats: turn sign-in on before real buyers write in.
 */
export async function buyerChats(business: Business, userId?: string): Promise<{ token: string; accountId: string; chats: BuyerChat[] } | null> {
  const accountId = whopAccount(business);
  if (isSandbox() || !accountId) return null;
  const chatUser = userId ?? (await whopApi<{ owner: { id: string } }>(`/accounts/${accountId}`)).owner.id;
  const [{ token }, list] = await Promise.all([
    whopApi<{ token: string }>("/access_tokens", {
      account_id: accountId,
      user_id: chatUser,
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

// ---- Refunds and disputes ----

/** Whop money ({ amount: "12.50" } or a plain number of dollars) as cents. */
const centsOf = (money: unknown): number => {
  const amount = typeof money === "object" && money !== null ? (money as { amount?: unknown }).amount : money;
  const n = Number(amount ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/** The Whop payments behind an order: the first payment (whole order or deposit) and the balance, if paid. */
const paymentsOf = (order: Order) => [order.whopPaymentId, order.deposit?.balance.paymentId].filter((id): id is string => Boolean(id));

/** Refunded so far, as Whop has it, across the order's payments. Whop is the record; this only reads it. */
async function refundedAtWhop(order: Order): Promise<number> {
  const payments = await Promise.all(paymentsOf(order).map((id) => whopApi<{ refunded_amount?: unknown }>(`/payments/${id}`)));
  return payments.reduce((sum, p) => sum + centsOf(p.refunded_amount), 0);
}

/** The order with its refunded total set; "refunded" once everything paid has come back. */
export function withRefunded(order: Order, refundedCents: number): Order {
  const refunded = Math.min(refundedCents, paidCents(order));
  return { ...order, refundedCents: refunded, status: refunded > 0 && refunded >= paidCents(order) ? "refunded" : order.status === "refunded" ? "paid" : order.status };
}

/**
 * The owner refunds a buyer, all of what's left or part of it. Whop refunds the card and emails the buyer.
 * Takes it from the balance payment first, then the first payment. Sandbox orders just record it.
 */
export async function refundOrder(order: Order, amountCents?: number): Promise<Order> {
  const left = paidCents(order) - (order.refundedCents ?? 0);
  const amount = amountCents ?? left;
  if (amount <= 0 || amount > left) throw new Error(left > 0 ? `You can refund up to $${(left / 100).toFixed(2)}.` : "This order is already fully refunded.");
  if (order.sandbox || isSandbox()) return withRefunded(order, (order.refundedCents ?? 0) + amount);

  // Each payment can give back what it took, less what it already gave back.
  let todo = amount;
  for (const id of [...paymentsOf(order)].reverse()) {
    if (todo <= 0) break;
    const p = await whopApi<{ total?: unknown; refunded_amount?: unknown; refundable?: boolean }>(`/payments/${id}`);
    const room = centsOf(p.total) - centsOf(p.refunded_amount);
    if (!p.refundable || room <= 0) continue;
    const take = Math.min(room, todo);
    await whopApi(`/payments/${id}/refund`, { ...(take < centsOf(p.total) && { partial_amount: take / 100 }), metadata: { orderId: order.id } }, { idempotencyKey: `refund-${order.id}-${id}-${order.refundedCents ?? 0}-${take}` });
    todo -= take;
  }
  if (todo === amount) throw new Error("Whop says this payment can't be refunded from here. Refund it in your Whop dashboard.");
  // Whop's refund webhooks settle the exact amount; until then, count what was asked for.
  const atWhop = await refundedAtWhop(order).catch(() => 0);
  return withRefunded(order, Math.max(atWhop, (order.refundedCents ?? 0) + amount - todo));
}

/** A Whop dispute as Proof keeps it. */
export function toDispute(d: { id: string; status?: string; reason?: string | null; amount?: unknown; evidence_due_at?: string | null; inquiry?: boolean | null }): Dispute {
  return {
    id: d.id,
    status: d.status ?? "needs_response",
    ...(d.reason && { reason: d.reason.replace(/_/g, " ") }),
    // Disputes give their amount in whole units of the currency (dollars).
    amountCents: centsOf(d.amount),
    ...(d.evidence_due_at && { evidenceDueAt: d.evidence_due_at }),
    ...(d.inquiry && { inquiry: true }),
  };
}

// ---- Deposits: billing the balance with a Whop invoice ----

const DAY = 86_400_000;

/**
 * The owner bills the balance of a deposit order. With a card Whop saved at checkout, Whop charges it the day
 * before the event (or now, if that's passed). Without one, Whop emails the buyer an invoice due at the event.
 * Sandbox orders are marked paid straight away.
 */
export async function billBalance(business: Business, order: Order, now = new Date()): Promise<Order> {
  const balance = order.deposit?.balance;
  if (!balance) throw new Error("This order was paid in full.");
  if (balance.status === "paid") throw new Error("The balance is already paid.");
  if (balance.invoiceId && balance.status !== "past_due") throw new Error("The balance is already billed.");
  if (order.sandbox || isSandbox()) return { ...order, deposit: { ...order.deposit!, balance: { ...balance, status: "paid", paidAt: now.toISOString(), paymentId: `sandbox_balance_${order.id}` } } };

  const accountId = whopAccount(business);
  if (!accountId) throw new Error(`${business.name} hasn't connected Whop yet`);
  if (!order.whopMemberId) throw new Error("Whop didn't say which customer this is, so bill the balance from your Whop dashboard.");
  const day = new Date(order.eventAt).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });
  const invoice = await whopApi<{ id: string; checkout_link?: string | null }>(
    "/invoices",
    {
      account_id: accountId,
      member_id: order.whopMemberId,
      items: [{ quantity: 1, variant: { currency: "usd", billing_type: "one_time", initial_price: balance.cents / 100, title: `Balance: catering on ${day}`.slice(0, 80) } }],
      due_at: order.eventAt,
      time_zone: "America/New_York",
      memo: `The rest of your catering order from ${business.name} for ${day}. You paid a $${((order.deposit!.cents) / 100).toFixed(2)} deposit.`,
      metadata: { orderId: order.id, kind: "balance" },
      ...(order.whopPaymentMethodId && { payment_method_id: order.whopPaymentMethodId }),
    },
    { idempotencyKey: `balance-${order.id}-${balance.invoiceId ?? "first"}` },
  );
  const dayBefore = Date.parse(order.eventAt) - DAY;
  if (order.whopPaymentMethodId) {
    const chargeAt = dayBefore > now.getTime() + 3_600_000 ? new Date(dayBefore).toISOString() : undefined;
    await whopApi(`/invoices/${invoice.id}/issue`, chargeAt ? { charge_at: chargeAt } : {}, { idempotencyKey: `issue-${invoice.id}` });
    return { ...order, deposit: { ...order.deposit!, balance: { ...balance, status: "scheduled", invoiceId: invoice.id, chargeAt: chargeAt ?? now.toISOString(), dueAt: order.eventAt, ...(invoice.checkout_link && { payUrl: invoice.checkout_link }) } } };
  }
  await whopApi(`/invoices/${invoice.id}/send`, {}, { idempotencyKey: `send-${invoice.id}` });
  return { ...order, deposit: { ...order.deposit!, balance: { ...balance, status: "sent", invoiceId: invoice.id, dueAt: order.eventAt, ...(invoice.checkout_link && { payUrl: invoice.checkout_link }) } } };
}

// ---- Webhook events beyond the first payment ----

const ordersBy = async (match: (o: Order) => boolean) => (await listItems("orders")).filter(match);

/**
 * Applies one Whop webhook event to Proof's orders. Returns what it did, for the log.
 * Safe to repeat: each handler sets state from the event (or from Whop) rather than adding to it.
 */
export async function applyWhopEvent(event: { type: string; data?: Record<string, any>; timestamp?: string }): Promise<string> {
  const data = event.data ?? {};
  switch (event.type) {
    case "payment.succeeded": {
      const meta = data.metadata ?? {};
      if (meta.kind === "balance" && meta.orderId) return markBalancePaid({ orderId: meta.orderId, paymentId: data.id, paidAt: data.paid_at ?? event.timestamp });
      if (!meta.draftId) return `payment ${data.id} has no draftId, not ours`;
      if (meta.kind === "lead" && (await leadPaid(meta.draftId))) return `lead invoice ${meta.draftId} already recorded`;
      const items = typeof meta.items === "string" ? JSON.parse(meta.items) : meta.items;
      const order = await recordPayment({
        draftId: meta.draftId,
        items,
        fulfilment: meta.fulfilment === "delivery" ? "delivery" : "pickup",
        paymentId: data.id,
        whopUserId: data.user?.id ?? undefined,
        whopMemberId: data.member_id ?? data.member?.id ?? undefined,
        whopPaymentMethodId: data.payment_method_id ?? undefined,
        // total.amount is a string in dollars, e.g. "291.00".
        totalCents: centsOf(data.total),
        ...(meta.kind === "deposit" && meta.orderTotalCents && { orderTotalCents: Number(meta.orderTotalCents) }),
        ...(typeof meta.buyerPhone === "string" && { buyerPhone: meta.buyerPhone }),
        ...(typeof meta.buyerUserId === "string" && { buyerUserId: meta.buyerUserId }),
        promo: { whopId: data.promo_code_id ?? data.promo_code?.id },
        paidAt: event.timestamp,
        sandbox: false,
      });
      const business = await getItem("businesses", order.businessId);
      if (business) await pushOwner(business, { title: "New paid order", content: `$${(paidCents(order) / 100).toFixed(2)} paid for ${new Date(order.eventAt).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" })}.`, restPath: "/orders" });
      return `order ${order.id} recorded`;
    }
    case "refund.created":
    case "refund.updated": {
      const paymentId = data.payment?.id ?? data.payment_id;
      const orders = await ordersBy((o) => paymentsOf(o).includes(paymentId));
      for (const order of orders) await putItem("orders", withRefunded(order, await refundedAtWhop(order)));
      return orders.length ? `refund on ${orders.map((o) => o.id).join(", ")}` : `refund on payment ${paymentId}, not ours`;
    }
    case "dispute.created":
    case "dispute.updated": {
      const paymentId = data.payment?.id ?? data.payment_id;
      const orders = await ordersBy((o) => paymentsOf(o).includes(paymentId));
      for (const order of orders) {
        await putItem("orders", { ...order, dispute: toDispute(data as Parameters<typeof toDispute>[0]) });
        const business = event.type === "dispute.created" ? await getItem("businesses", order.businessId) : null;
        if (business) await pushOwner(business, { title: "A buyer disputed a payment", content: `Answer it in your Whop dashboard${data.evidence_due_at ? ` by ${new Date(data.evidence_due_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}.`, restPath: "/orders" });
      }
      return orders.length ? `dispute on ${orders.map((o) => o.id).join(", ")}` : `dispute on payment ${paymentId}, not ours`;
    }
    case "invoice.paid":
      if (data.metadata?.kind === "lead") return recordLeadInvoice(data, event.timestamp);
      return markBalancePaid({ invoiceId: data.id, paymentId: data.payment?.id, paidAt: event.timestamp });
    case "invoice.past_due":
    case "invoice.voided": {
      const orders = await ordersBy((o) => o.deposit?.balance.invoiceId === data.id);
      for (const order of orders) {
        if (order.deposit!.balance.status === "paid") continue;
        await putItem("orders", { ...order, deposit: { ...order.deposit!, balance: { ...order.deposit!.balance, status: event.type === "invoice.past_due" ? "past_due" : "void" } } });
      }
      return `invoice ${data.id} ${event.type.split(".")[1]}`;
    }
    default:
      return `ignored ${event.type}`;
  }
}

async function markBalancePaid(p: { orderId?: string; invoiceId?: string; paymentId?: string; paidAt?: string }): Promise<string> {
  const orders = p.orderId ? [await getItem("orders", p.orderId)].filter((o): o is Order => Boolean(o)) : await ordersBy((o) => o.deposit?.balance.invoiceId === p.invoiceId);
  for (const order of orders) {
    if (!order.deposit || order.deposit.balance.status === "paid") continue;
    const balance = { ...order.deposit.balance, status: "paid" as const, paidAt: p.paidAt ?? new Date().toISOString(), ...(p.paymentId && { paymentId: p.paymentId }) };
    await putItem("orders", { ...order, deposit: { ...order.deposit, balance } });
  }
  return orders.length ? `balance paid on ${orders.map((o) => o.id).join(", ")}` : "balance payment, not ours";
}

// ---- First-order codes ----

/**
 * Sets the business's first-order offer: plans its codes, makes the new ones in Whop and turns off the ones it
 * replaced. A sandbox business (or no WHOP_API_KEY) keeps the codes in Proof only, for the demo.
 */
export async function syncPromoCodes(business: Business, percentOff: number): Promise<PromoCode[]> {
  const planned = planPromoCodes(business, percentOff);
  const accountId = whopAccount(business);
  if (business.sandbox || isSandbox() || !accountId) return planned;

  const made: PromoCode[] = [];
  for (const p of planned) {
    if (p.whopId) { made.push(p); continue; }
    const created = await whopApi<{ id: string }>(
      "/promo_codes",
      { account_id: accountId, code: p.code, promo_type: "percentage", amount_off: p.percentOff, base_currency: "usd", new_users_only: true, one_per_customer: true, unlimited_stock: true, promo_duration_months: 1 },
      { idempotencyKey: `promo-${business.id}-${p.code}` },
    );
    made.push({ ...p, whopId: created.id });
  }
  const keep = new Set(made.map((p) => p.whopId));
  for (const old of business.promoCodes ?? []) {
    if (old.whopId && !keep.has(old.whopId)) await whopApi(`/promo_codes/${old.whopId}/deactivate`, {}).catch((e) => console.error(`promo: couldn't turn off ${old.code}`, e));
  }
  return made;
}

// ---- Push notifications to the owner's Whop app ----

/**
 * Sends the business's own team a push notification in the Whop app (an account notification). Only the owner
 * gets these; never buyers. Needs an app API key (Whop attributes every notification to an app). Never throws:
 * a missed alert must not stop matching or a webhook, and the Inbox count is still there.
 */
export async function pushOwner(business: Business, note: { title: string; content: string; restPath?: string }): Promise<boolean> {
  const accountId = whopAccount(business);
  if (business.sandbox || isSandbox() || !accountId || process.env.WHOP_PUSH === "off") return false;
  try {
    await whopApi("/notifications", {
      account_id: accountId,
      title: note.title.slice(0, 100),
      content: note.content.slice(0, 500),
      ...(business.ownerWhopUserIds?.length && { user_ids: business.ownerWhopUserIds }),
      ...(note.restPath && { rest_path: note.restPath }),
    });
    return true;
  } catch (e) {
    console.error(`push: couldn't alert ${business.name}`, e);
    return false;
  }
}

// ---- Leads: the offer comes with a Whop invoice for the suggested order ----

/**
 * On the owner's approval of a lead email that has an address: makes a "direct" request with the suggested order
 * (so payment and Orders work as for replies), then a Whop invoice with one line per menu item that Whop emails
 * to the organiser. Returns the link to pay. Sandbox: the usual order page, where "Pay (sandbox)" works.
 * Safe to repeat: the ids come from the lead and business, and Whop dedupes on the idempotency keys.
 */
export async function invoiceLead(business: Business, lead: Lead, email: LeadEmail, site: string): Promise<{ draftId: string; payUrl: string; invoiced: boolean }> {
  if (!email.to) throw new Error("This lead has no email address to invoice.");
  const key = createHash("sha256").update(`${lead.id}|${business.id}`).digest("hex").slice(0, 16);
  const draftId = `d-lead-${key}`;
  const items = email.items.filter((i) => i.quantity > 0);
  if (!items.length) throw new Error("The email suggests no items to invoice. Edit it, or send it without an invoice.");
  const totalCents = priceOrder(business, items);
  const now = new Date().toISOString();
  const sandbox = Boolean(business.sandbox || lead.sandbox || isSandbox());
  const eventAt = lead.startsAt && Date.parse(lead.startsAt) > Date.now() ? lead.startsAt : undefined;

  let payUrl = `${site}/#/o/${draftId}`;
  if (!sandbox) {
    const accountId = whopAccount(business);
    if (!accountId) throw new Error(`${business.name} hasn't connected Whop yet`);
    const menu = new Map(business.menu.map((m) => [m.id, m]));
    const day = eventAt ? new Date(eventAt).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }) : undefined;
    const invoice = await whopApi<{ id: string; checkout_link?: string | null }>(
      "/invoices",
      {
        account_id: accountId,
        email_address: email.to,
        items: items.map((i) => {
          const m = menu.get(i.menuItemId)!;
          return { quantity: i.quantity, variant: { currency: "usd", billing_type: "one_time", initial_price: m.priceCents / 100, title: m.name.slice(0, 80) } };
        }),
        // Due before the event, or in a week when the page gave no date.
        due_at: eventAt ?? new Date(Date.now() + 7 * DAY).toISOString(),
        time_zone: "America/New_York",
        memo: `Catering for ${lead.name}${day ? ` on ${day}` : ""} from ${business.name}. Reply to ${business.name}'s email to change anything.`,
        metadata: { kind: "lead", draftId, items: JSON.stringify(items), fulfilment: "delivery" },
      },
      { idempotencyKey: `lead-invoice-${key}` },
    );
    await whopApi(`/invoices/${invoice.id}/send`, {}, { idempotencyKey: `send-${invoice.id}` });
    if (invoice.checkout_link) payUrl = invoice.checkout_link;
  }

  if (!(await getItem("requests", `req-lead-${key}`))) {
    const request: CateringRequest = {
      id: `req-lead-${key}`,
      source: "direct",
      url: lead.url,
      postedAt: now,
      foundAt: now,
      text: `Invoiced from your offer to ${lead.name}.`,
      wants: { ...(eventAt && { eventAt }), ...(lead.headcount && { headcount: lead.headcount }), ...(lead.place && { place: lead.place }), diets: [] },
      score: 1,
      status: "matched",
      // The owner approved the offer; the invoice is what went out.
      matches: [{ businessId: business.id, score: 1, reasons: [`your offer to ${lead.name}`], draft: { id: draftId, message: email.body, items, totalCents, status: "sent", approvedBy: "app", decidedAt: now, paymentUrl: payUrl } }],
      ...(sandbox && { sandbox: true }),
    };
    await putItem("requests", request);
  }
  return { draftId, payUrl, invoiced: !sandbox };
}

/** Whether a lead invoice's order is already recorded (Whop may report it as invoice.paid and payment.succeeded). */
async function leadPaid(draftId: string): Promise<boolean> {
  const found = await findDraft(draftId);
  return Boolean(found && (await paidOrderFor(found.request, found.match.businessId)));
}

async function recordLeadInvoice(data: Record<string, any>, paidAt?: string): Promise<string> {
  const meta = data.metadata;
  if (!meta.draftId || (await leadPaid(meta.draftId))) return `lead invoice ${data.id} already recorded`;
  const found = await findDraft(meta.draftId);
  if (!found) return `lead invoice ${data.id}: no draft ${meta.draftId}`;
  const order = await recordPayment({
    draftId: meta.draftId,
    items: typeof meta.items === "string" ? JSON.parse(meta.items) : found.match.draft.items,
    fulfilment: meta.fulfilment === "pickup" ? "pickup" : "delivery",
    paymentId: data.payment?.id ?? data.id,
    totalCents: centsOf(data.total) || found.match.draft.totalCents,
    paidAt,
    sandbox: false,
  });
  return `order ${order.id} recorded from lead invoice ${data.id}`;
}
