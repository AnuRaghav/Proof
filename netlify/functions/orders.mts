// Track C owns this file. Paid orders for one business.
import type { Config } from "@netlify/functions";
import type { OrdersResponse } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems } from "../lib/store.mts";

// GET /api/orders?business=…   soonest event first
export default async (req: Request) => {
  await ensureSeed();
  const businessId = new URL(req.url).searchParams.get("business");
  if (!businessId) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });
  const orders = (await listItems("orders")).filter((o) => o.businessId === businessId).sort((a, b) => a.eventAt.localeCompare(b.eventAt));
  return Response.json({ orders } satisfies OrdersResponse);
};

export const config: Config = { path: "/api/orders", method: "GET" };
