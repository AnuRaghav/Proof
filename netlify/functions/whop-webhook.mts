// Track C owns this file. Whop calls it when a buyer pays.
import type { Config } from "@netlify/functions";
import { verifyWebhook } from "../lib/whop.mts";

// POST /api/whop-webhook
// To build (Track C): after verifying, find the draft from the payment's metadata, create the Order
// (store "orders"), mark the draft and request paid, and save an Outcome with result "paid".
export default async (req: Request) => {
  const body = await req.text();
  if (!verifyWebhook(body, req.headers)) return new Response("Unverified webhook", { status: 401 });
  console.log("whop-webhook: verified payment, order creation not built yet");
  return new Response("not built yet", { status: 501 });
};

export const config: Config = { path: "/api/whop-webhook", method: "POST" };
