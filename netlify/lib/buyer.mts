// The buyer's private key to the chat about their order. The order link (#/o/<draft>) may be public, for example in
// a Reddit reply, so it shows the order but never the chat. After paying, the buyer is sent to the same page with
// ?k=<key>; only that link opens the chat. The key is an HMAC of the draft id: nothing to store, and the owner's
// screens never see it (except for sandbox orders, which are made up and show both sides for the demo).
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(sandbox: boolean): string {
  const s = process.env.SESSION_SECRET ?? process.env.WHOP_API_KEY;
  if (s) return s;
  if (sandbox) return "proof-sandbox-buyer-chat";
  throw new Error("Set SESSION_SECRET to give buyers a chat link");
}

export const buyerKey = (draftId: string, sandbox: boolean) =>
  createHmac("sha256", secret(sandbox)).update(`buyer-chat:${draftId}`).digest("base64url").slice(0, 24);

export function isBuyerKey(draftId: string, sandbox: boolean, k: string | null | undefined): boolean {
  if (!k) return false;
  let want: Buffer;
  try {
    want = Buffer.from(buyerKey(draftId, sandbox));
  } catch {
    return false;
  }
  const got = Buffer.from(k);
  return want.length === got.length && timingSafeEqual(want, got);
}
