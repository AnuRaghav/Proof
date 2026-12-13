// The buyer's side of the order chat: the private key in their link, and the thread both sides write in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buyerKey, isBuyerKey } from "../netlify/lib/buyer.mts";
import { BAKERY_ID, buildSeed } from "../netlify/lib/seed.mts";
import { OrderThreadSchema } from "../netlify/lib/store.mts";
import { startWhopCheckout } from "../netlify/lib/whop.mts";

const withEnv = async (env: Record<string, string | undefined>, fn: () => unknown) => {
  const old = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(env)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  try {
    await fn();
  } finally {
    for (const [k, v] of Object.entries(old)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
};

test("only the draft's own key opens its chat", () =>
  withEnv({ SESSION_SECRET: "s1", WHOP_API_KEY: undefined }, () => {
    const k = buyerKey("d-1", false);
    assert.ok(isBuyerKey("d-1", false, k));
    assert.ok(!isBuyerKey("d-2", false, k), "another draft's key");
    assert.ok(!isBuyerKey("d-1", false, undefined), "the plain order link, with no key");
    assert.ok(!isBuyerKey("d-1", false, k.slice(0, -1) + (k.endsWith("A") ? "B" : "A")), "a changed key");
    assert.equal(buyerKey("d-1", true), k, "the same key whether or not it's sandbox, once a secret is set");
  }));

test("a key made with another secret doesn't work", () =>
  withEnv({ SESSION_SECRET: "s1", WHOP_API_KEY: undefined }, async () => {
    const k = buyerKey("d-1", false);
    await withEnv({ SESSION_SECRET: "s2" }, () => assert.ok(!isBuyerKey("d-1", false, k)));
  }));

test("without a secret, sandbox chats still work and live ones are refused rather than guessable", () =>
  withEnv({ SESSION_SECRET: undefined, WHOP_API_KEY: undefined }, () => {
    assert.ok(isBuyerKey("d-1", true, buyerKey("d-1", true)));
    assert.throws(() => buyerKey("d-1", false));
    assert.ok(!isBuyerKey("d-1", false, buyerKey("d-1", true)));
  }));

test("Whop sends the buyer back to the order page with their chat key", async () => {
  const bakery = buildSeed().businesses.find((b) => b.id === BAKERY_ID)!;
  let sent: any;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit = {}) => {
    sent = JSON.parse(init.body as string);
    return Response.json({ purchase_url: "https://whop.com/checkout/ch_1" });
  }) as typeof fetch;
  try {
    await withEnv({ WHOP_API_KEY: "test-key", SESSION_SECRET: undefined, URL: "https://proof.example" }, () =>
      startWhopCheckout({ ...bakery, sandbox: false, whopCompanyId: "biz_1" }, 9500, { draftId: "d-9", items: [], fulfilment: "pickup" }),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  const url = new URL(sent.redirect_url.replace("#/", ""));
  assert.equal(url.pathname, "/o/d-9");
  await withEnv({ WHOP_API_KEY: "test-key", SESSION_SECRET: undefined }, () => assert.ok(isBuyerKey("d-9", false, url.searchParams.get("k"))));
});

test("a thread holds both sides' messages", () => {
  const thread = { id: "ord-1", businessId: "b", sandbox: true, messages: [
    { from: "owner", text: "Ready at 8:30.", at: "2026-12-13T10:00:00Z" },
    { from: "buyer", text: "Thanks! Can we add napkins?", at: "2026-12-13T10:05:00Z" },
  ] };
  assert.ok(OrderThreadSchema.safeParse(thread).success);
  assert.ok(!OrderThreadSchema.safeParse({ ...thread, messages: [{ from: "someone", text: "hi", at: "2026-12-13T10:00:00Z" }] }).success);
});
