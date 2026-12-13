// Track C owns this file. Paid orders for one business, and the owner's two money actions on one.
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { ownedBusiness } from "../lib/auth.mts";
import type { Order, OrderAction, OrdersResponse } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { getItem, listItems, putItem } from "../lib/store.mts";
import { billBalance, refundOrder } from "../lib/whop.mts";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ businessId: z.string().min(1), orderId: z.string().min(1), action: z.literal("refund"), amountCents: z.number().int().positive().optional() }),
  z.object({ businessId: z.string().min(1), orderId: z.string().min(1), action: z.literal("bill_balance") }),
]) satisfies z.ZodType<OrderAction>;

// GET  /api/orders?business=…   soonest event first
// POST /api/orders  body: OrderAction → the updated Order
//   refund:       Whop refunds the buyer's card (all that's left, or amountCents) and emails them.
//   bill_balance: Whop charges the card it saved the day before the event, or emails an invoice.
// Both reach the buyer, so both happen only when the owner taps them (CLAUDE.md).
export default async (req: Request) => {
  await ensureSeed();
  if (req.method === "GET") {
    const owned = await ownedBusiness(req, new URL(req.url).searchParams.get("business"));
    if (owned instanceof Response) return owned;
    const orders = (await listItems("orders")).filter((o) => o.businessId === owned.id).sort((a, b) => a.eventAt.localeCompare(b.eventAt));
    return Response.json({ orders } satisfies OrdersResponse);
  }

  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid action" }, { status: 400 });
  const a = parsed.data;
  const owned = await ownedBusiness(req, a.businessId);
  if (owned instanceof Response) return owned;
  const order = await getItem("orders", a.orderId);
  if (!order || order.businessId !== owned.id) return Response.json({ error: "No such order" }, { status: 404 });

  let next: Order;
  try {
    next = a.action === "refund" ? await refundOrder(order, a.amountCents) : await billBalance(owned, order);
  } catch (e) {
    console.error(`orders: ${a.action} failed`, e);
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  return Response.json(await putItem("orders", next));
};

export const config: Config = { path: "/api/orders", method: ["GET", "POST"] };
