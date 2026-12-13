// Track C owns this file. Buyer chats on Whop, for the Messages tab of the Inbox.
import type { Config } from "@netlify/functions";
import { ownedBusiness, sessionUser } from "../lib/auth.mts";
import { getItem } from "../lib/store.mts";
import { buyerChats, openBuyerChat } from "../lib/whop.mts";

// GET  /api/whop-chat?business=…   { sandbox: true } or { sandbox: false, token, accountId, chats }
// POST /api/whop-chat  { businessId, orderId }   opens the chat with that order's buyer: { channelId }
export default async (req: Request) => {
  if (req.method === "GET") {
    const business = await ownedBusiness(req, new URL(req.url).searchParams.get("business"));
    if (business instanceof Response) return business;
    try {
      // The chat token is for whoever signed in with Whop; before sign-in is on, the Whop account's owner.
      const session = await buyerChats(business, sessionUser(req)?.id);
      return Response.json(session ? { sandbox: false, ...session } : { sandbox: true });
    } catch (e) {
      console.error("whop-chat:", e);
      return Response.json({ error: (e as Error).message }, { status: 502 });
    }
  }

  const { businessId, orderId } = ((await req.json().catch(() => ({}))) ?? {}) as { businessId?: string; orderId?: string };
  const business = await ownedBusiness(req, businessId);
  if (business instanceof Response) return business;
  const order = orderId ? await getItem("orders", orderId) : null;
  if (!order || order.businessId !== business.id) return Response.json({ error: "No such order" }, { status: 404 });
  try {
    return Response.json({ channelId: await openBuyerChat(business, order) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
};

export const config: Config = { path: "/api/whop-chat", method: ["GET", "POST"] };
