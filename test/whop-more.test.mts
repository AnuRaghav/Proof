// Deposits, refunds, disputes, first-order codes, owner alerts and Sign in with Whop.
// Whop's API is replaced with a fake fetch; nothing here touches Blobs or the network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { canManage, readSigned, signValue } from "../netlify/lib/auth.mts";
import { checkLead, draftLeadEmail, type LeadCheck } from "../netlify/lib/leads.mts";
import type { Business, Lead, Order } from "../netlify/lib/model.mts";
import { depositFor, findPromo, netCents, offerLine, paidCents, planPromoCodes, promoCodeFor } from "../netlify/lib/offers.mts";
import { adText } from "../netlify/lib/promote.mts";
import { BAKERY_ID, buildSeed } from "../netlify/lib/seed.mts";
import { BusinessUpdateSchema, OrderSchema } from "../netlify/lib/store.mts";
import { billBalance, pushOwner, refundOrder, startWhopCheckout, syncPromoCodes, toDispute, withRefunded } from "../netlify/lib/whop.mts";

const seed = buildSeed();
const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
const live: Business = { ...bakery, sandbox: false, whopCompanyId: "biz_live", ownerWhopUserIds: ["user_owner"] };

const order = (o: Partial<Order> = {}): Order => ({
  id: "ord-pay_1", requestId: "req-1", businessId: live.id, items: [{ menuItemId: "bagel-platter-12", quantity: 4 }], totalCents: 29100,
  eventAt: "2027-01-20T08:00:00-05:00", fulfilment: "pickup", whopPaymentId: "pay_1", status: "paid", source: "web", ...o,
});

/** Runs fn with WHOP_API_KEY set and fetch answered by `answer`; returns the calls made. */
async function withWhop(answer: (url: string, body: any) => unknown, fn: () => Promise<void>) {
  const calls: { url: string; method: string; body: any; headers: Record<string, string> }[] = [];
  const realFetch = globalThis.fetch;
  process.env.WHOP_API_KEY = "test-key";
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ url, method: init.method ?? "GET", body, headers: init.headers as Record<string, string> });
    return Response.json(answer(url, body));
  }) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.WHOP_API_KEY;
  }
  return calls;
}

// ---- Deposits ----

test("big orders pay a deposit; small ones, and businesses without deposits, pay in full", () => {
  const b = { deposit: { percent: 25, fromCents: 25000 } };
  assert.deepEqual(depositFor(b, 29100), { cents: 7275, balanceCents: 21825 });
  assert.equal(depositFor(b, 24999), null, "under the threshold");
  assert.equal(depositFor({}, 29100), null, "no deposit set");
  assert.equal(depositFor({ deposit: { percent: 100, fromCents: 0 } }, 29100), null, "100% is just paying in full");
  const d = depositFor({ deposit: { percent: 33, fromCents: 0 } }, 10001)!;
  assert.equal(d.cents + d.balanceCents, 10001, "deposit and balance always add up to the order");
});

test("a deposit checkout charges the deposit and tells the webhook the whole order", async () => {
  const calls = await withWhop(() => ({ purchase_url: "https://whop.com/checkout/ch_2" }), async () => {
    await startWhopCheckout(live, 7275, { draftId: "d-1", items: [{ menuItemId: "bagel-platter-12", quantity: 4 }], fulfilment: "pickup", orderTotalCents: 29100 });
  });
  assert.equal(calls[0].body.variant.initial_price, 72.75);
  assert.equal(calls[0].body.metadata.kind, "deposit");
  assert.equal(calls[0].body.metadata.orderTotalCents, "29100");
  assert.match(calls[0].body.variant.title, /^Deposit: catering from/);
});

test("what's been paid counts the balance only once it's paid", () => {
  const due = order({ deposit: { cents: 7275, balance: { cents: 21825, status: "due" } } });
  assert.equal(paidCents(due), 7275);
  assert.equal(paidCents({ ...due, deposit: { ...due.deposit!, balance: { ...due.deposit!.balance, status: "paid" } } }), 29100);
  assert.equal(netCents({ ...due, refundedCents: 1000 }), 6275);
  assert.equal(paidCents(order()), 29100, "paid in full");
});

test("billing the balance with a saved card schedules Whop to charge it the day before the event", async () => {
  const o = order({ whopMemberId: "mber_1", whopPaymentMethodId: "payt_1", deposit: { cents: 7275, balance: { cents: 21825, status: "due" } } });
  let next!: Order;
  const calls = await withWhop((url) => (url.endsWith("/invoices") ? { id: "inv_1", checkout_link: "https://whop.com/pay/inv_1" } : { ok: true }), async () => {
    next = await billBalance(live, o, new Date("2027-01-10T12:00:00Z"));
  });
  const [create, issue] = calls;
  assert.ok(create.url.endsWith("/invoices"));
  assert.equal(create.body.member_id, "mber_1");
  assert.equal(create.body.payment_method_id, "payt_1");
  assert.equal(create.body.items[0].variant.initial_price, 218.25);
  assert.deepEqual(create.body.metadata, { orderId: o.id, kind: "balance" });
  assert.ok(issue.url.endsWith("/invoices/inv_1/issue"));
  assert.equal(issue.body.charge_at, new Date(Date.parse(o.eventAt) - 86_400_000).toISOString());
  assert.equal(next.deposit!.balance.status, "scheduled");
  assert.equal(next.deposit!.balance.invoiceId, "inv_1");
});

test("without a saved card, Whop emails the invoice; a sandbox order is just marked paid", async () => {
  const o = order({ whopMemberId: "mber_1", deposit: { cents: 7275, balance: { cents: 21825, status: "due" } } });
  let next!: Order;
  const calls = await withWhop((url) => (url.endsWith("/invoices") ? { id: "inv_2" } : {}), async () => {
    next = await billBalance(live, o);
  });
  assert.ok(calls[1].url.endsWith("/invoices/inv_2/send"));
  assert.equal(next.deposit!.balance.status, "sent");

  const sandboxed = await billBalance(bakery, { ...o, sandbox: true });
  assert.equal(sandboxed.deposit!.balance.status, "paid");
  await assert.rejects(billBalance(bakery, { ...o, sandbox: true, deposit: undefined }), /paid in full/);
  await assert.rejects(billBalance(live, { ...o, deposit: { ...o.deposit!, balance: { ...o.deposit!.balance, status: "sent", invoiceId: "inv_2" } } }), /already billed/);
});

// ---- Refunds and disputes ----

test("refunds: sandbox records them, a full refund marks the order refunded, and you can't refund more than was paid", async () => {
  const o = order({ sandbox: true });
  const part = await refundOrder(o, 1000);
  assert.equal(part.refundedCents, 1000);
  assert.equal(part.status, "paid");
  const rest = await refundOrder(part);
  assert.equal(rest.refundedCents, 29100);
  assert.equal(rest.status, "refunded");
  await assert.rejects(refundOrder(rest), /already fully refunded/);
  await assert.rejects(refundOrder(o, 30000), /up to \$291\.00/);
  assert.equal(withRefunded(rest, 0).status, "paid", "a reversed refund puts it back");
});

test("a live partial refund asks Whop for the partial amount on the payment", async () => {
  let next!: Order;
  let refunded = 0;
  const calls = await withWhop((url, body) => {
    if (url.endsWith("/refund")) { refunded += Math.round((body.partial_amount ?? 291) * 100); return { id: "rf_1", status: "pending" }; }
    return { total: { amount: "291.00" }, refunded_amount: { amount: (refunded / 100).toFixed(2) }, refundable: true };
  }, async () => {
    next = await refundOrder(order(), 5000);
  });
  const refund = calls.find((c) => c.url.endsWith("/payments/pay_1/refund"))!;
  assert.equal(refund.body.partial_amount, 50);
  assert.ok(refund.headers["Idempotency-Key"]);
  assert.equal(next.refundedCents, 5000);
});

test("disputes keep the amount, reason and deadline Whop sends", () => {
  assert.deepEqual(toDispute({ id: "dspt_1", status: "needs_response", reason: "product_not_received", amount: 291, evidence_due_at: "2027-02-01T00:00:00Z" }), {
    id: "dspt_1", status: "needs_response", reason: "product not received", amountCents: 29100, evidenceDueAt: "2027-02-01T00:00:00Z",
  });
});

test("orders with a deposit, refund, dispute and code fit the stored schema", () => {
  OrderSchema.parse(order({
    deposit: { cents: 7275, balance: { cents: 21825, status: "scheduled", invoiceId: "inv_1", chargeAt: "2027-01-19T13:00:00.000Z" } },
    refundedCents: 500, dispute: toDispute({ id: "dspt_1", amount: 5 }), promo: { code: "SUNSHINE-EVENTS10", channel: "leads" },
  }));
  assert.equal(BusinessUpdateSchema.safeParse({ promoCodes: [] }).success, false, "codes are set by the server");
  assert.equal(BusinessUpdateSchema.safeParse({ ownerWhopUserIds: ["user_x"] }).success, false, "owners are set by sign-in");
  assert.equal(BusinessUpdateSchema.safeParse({ deposit: null, firstOrderPercentOff: 10 }).success, true);
});

// ---- First-order codes ----

test("each channel gets its own code, kept while the offer doesn't change", () => {
  assert.equal(promoCodeFor("Sunshine Bagels", "leads", 10), "SUNSHINE-EVENTS10");
  assert.equal(promoCodeFor("Café Ōtoro!", "posts", 15), "CAF-POSTS15");
  const made = planPromoCodes({ name: "Sunshine Bagels", promoCodes: [{ channel: "leads", code: "SUNSHINE-EVENTS10", percentOff: 10, whopId: "promo_1" }] }, 10);
  assert.deepEqual(made.map((p) => [p.code, p.whopId]), [["SUNSHINE-EVENTS10", "promo_1"], ["SUNSHINE-POSTS10", undefined]]);
  assert.deepEqual(planPromoCodes({ name: "Sunshine Bagels" }, 0), [], "0 turns the offer off");
  assert.equal(findPromo({ promoCodes: made }, { code: " sunshine-events10 " })?.channel, "leads");
  assert.equal(findPromo({ promoCodes: made }, { whopId: "promo_1" })?.code, "SUNSHINE-EVENTS10");
  assert.equal(findPromo({ promoCodes: made }, { whopId: "promo_other" }), undefined);
});

test("codes go into lead emails and posts, each with its own channel's code", () => {
  assert.match(offerLine(bakery, "leads"), /SUNSHINE-EVENTS10 at checkout for 10% off/);
  assert.equal(offerLine({ promoCodes: [] }, "posts"), "");
  const lead: Lead = {
    id: "lead-x", kind: "office", name: "Office opening", url: "https://example.com/e", foundAt: "2027-01-01T00:00:00Z", foundBy: "link",
    startsAt: "2027-01-20T09:00:00-05:00", place: "Ardsley", headcount: 40, meals: [{ label: "Breakfast", at: "2027-01-20T09:00:00-05:00" }],
    summary: "An office opening", score: 0.5, status: "found", matches: [],
  };
  const now = new Date("2027-01-05T12:00:00Z");
  const check = checkLead(lead, bakery, now) as Extract<LeadCheck, { ok: true }>;
  assert.ok(check.ok);
  assert.match(draftLeadEmail(lead, bakery, check, "https://proof.test/#/b/x", now).body, /SUNSHINE-EVENTS10/);
  assert.match(adText(bakery, bakery.menu.slice(0, 1), "facebook", "Hungry?", "https://proof.test/#/b/x", "breakfast"), /SUNSHINE-POSTS10/);
});

test("turning the offer on makes the codes in Whop; changing it turns the old ones off", async () => {
  const calls = await withWhop((url, body) => (url.endsWith("/promo_codes") ? { id: `promo_${body.code}` } : {}), async () => {
    const made = await syncPromoCodes({ ...live, promoCodes: [{ channel: "leads", code: "SUNSHINE-EVENTS5", percentOff: 5, whopId: "promo_old" }] }, 10);
    assert.deepEqual(made.map((p) => p.whopId), ["promo_SUNSHINE-EVENTS10", "promo_SUNSHINE-POSTS10"]);
  });
  const create = calls.filter((c) => c.url.endsWith("/promo_codes"));
  assert.equal(create.length, 2);
  assert.deepEqual({ ...create[0].body, code: undefined }, { account_id: "biz_live", code: undefined, promo_type: "percentage", amount_off: 10, base_currency: "usd", new_users_only: true, one_per_customer: true, unlimited_stock: true, promo_duration_months: 1 });
  assert.ok(calls.some((c) => c.url.endsWith("/promo_codes/promo_old/deactivate")));
  assert.deepEqual((await syncPromoCodes(bakery, 10)).map((p) => p.whopId), [undefined, undefined], "sandbox codes stay in Proof");
});

// ---- Owner alerts ----

test("owner alerts go to the business's own Whop team, and never for sandbox businesses", async () => {
  const calls = await withWhop(() => ({ success: true }), async () => {
    assert.equal(await pushOwner(live, { title: "New catering request", content: "Someone wants bagels.", restPath: "/" }), true);
    assert.equal(await pushOwner(bakery, { title: "x", content: "y" }), false);
  });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith("/notifications"));
  assert.deepEqual(calls[0].body, { account_id: "biz_live", title: "New catering request", content: "Someone wants bagels.", user_ids: ["user_owner"], rest_path: "/" });
});

test("a failed alert doesn't throw", async () => {
  const realFetch = globalThis.fetch;
  process.env.WHOP_API_KEY = "k";
  globalThis.fetch = (async () => new Response("{}", { status: 403 })) as unknown as typeof fetch;
  try {
    assert.equal(await pushOwner(live, { title: "t", content: "c" }), false);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.WHOP_API_KEY;
  }
});

// ---- Sign in with Whop ----

test("sessions are signed: changed, foreign or expired ones are refused", () => {
  const now = Date.now();
  const token = signValue({ id: "user_1", exp: now + 60_000 }, "k1");
  assert.equal(readSigned<{ id: string; exp: number }>(token, "k1", now)?.id, "user_1");
  assert.equal(readSigned(token, "k2", now), null, "another key");
  assert.equal(readSigned(token.replace(/^./, "x"), "k1", now), null, "changed");
  assert.equal(readSigned(token, "k1", now + 120_000), null, "expired");
  assert.equal(readSigned(undefined, "k1"), null);
});

test("with sign-in on, only a business's own Whop users run it; sandbox stays open; off, everything is open", () => {
  assert.equal(canManage(null, live), true, "sign-in off");
  process.env.WHOP_CLIENT_ID = "app_test";
  try {
    assert.equal(canManage(null, live), false);
    assert.equal(canManage({ id: "user_other" }, live), false);
    assert.equal(canManage({ id: "user_owner" }, live), true);
    assert.equal(canManage(null, bakery), true, "sandbox demo");
  } finally {
    delete process.env.WHOP_CLIENT_ID;
  }
});
