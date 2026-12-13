// Track C owns this file. The owner messages a paying buyer through Whop chat.
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { BuyerMessage, OrderThread } from "../lib/model.mts";
import { ownedBusiness } from "../lib/auth.mts";
import { getItem, putItem } from "../lib/store.mts";
import { messageBuyer } from "../lib/whop.mts";
import { textBuyer } from "../lib/buyer-texts.mts";
import { canSend } from "../lib/sms.mts";

const MessageSchema = z.union([
  z.object({ businessId: z.string().min(1), orderId: z.string().min(1), text: z.string().trim().min(1).max(5000) }),
  z.object({ businessId: z.string().min(1), orderId: z.string().min(1), nudge: z.literal(true) }),
]) satisfies z.ZodType<BuyerMessage>;

// POST /api/message  body: BuyerMessage. The text is the owner's own, typed in the app: that is the approval.
//   Live order: sent to the buyer in the business's Whop support chat.
//   Sandbox order: kept in the order's sandbox thread and sent to nobody; returns { sandbox: true, thread }.
export default async (req: Request) => {
  const parsed = MessageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid message" }, { status: 400 });
  const { businessId, orderId } = parsed.data;
  const business = await ownedBusiness(req, businessId);
  if (business instanceof Response) return business;
  const order = await getItem("orders", orderId);
  if (!order || order.businessId !== businessId) return Response.json({ error: "No such order" }, { status: 404 });

  // The owner wrote in Whop's own chat (Proof doesn't see those messages): just tell the buyer to look.
  if ("nudge" in parsed.data) {
    if (!order.buyerPhone) return Response.json({ error: "This buyer didn't ask for texts." }, { status: 409 });
    if (!canSend()) return Response.json({ error: "Texting isn't set up (Twilio)." }, { status: 503 });
    const sent = await textBuyer({ ...order, buyerTextedAt: undefined }, business, "message");
    return sent ? Response.json({ texted: true }) : Response.json({ error: "The text didn't go through. Try again in a minute." }, { status: 502 });
  }
  const { text } = parsed.data;
  if (order.sandbox) {
    const old = await getItem("messages", order.id);
    const thread: OrderThread = { id: order.id, businessId, messages: [...(old?.messages ?? []), { from: "owner", text, at: new Date().toISOString() }], sandbox: true };
    const saved = await putItem("messages", thread);
    await textBuyer(order, business, "message");
    return Response.json({ sent: false, sandbox: true, thread: saved });
  }
  try {
    await messageBuyer(business, order, text);
  } catch (e) {
    console.error("message: Whop refused", e);
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
  await textBuyer(order, business, "message");
  return Response.json({ sent: true, sandbox: false });
};

export const config: Config = { path: "/api/message", method: "POST" };
