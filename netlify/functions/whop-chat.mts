// Track C owns this file. Buyer chats on Whop, for the Messages tab of the Inbox.
import type { Config } from "@netlify/functions";
import { getItem } from "../lib/store.mts";
import { buyerChats, openBuyerChat } from "../lib/whop.mts";

// GET  /api/whop-chat?business=…   { sandbox: true } or { sandbox: false, token, accountId, chats }
// POST /api/whop-chat  { businessId, orderId }   opens the chat with that order's buyer: { channelId }
export default async (req: Request) => {
  if (req.method === "GET") {
    const businessId = new URL(req.url).searchParams.get("business");
    const business = businessId ? await getItem("businesses", businessId) : null;
    if (!business) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });
    try {
      const session = await buyerChats(business);
      return Response.json(session ? { sandbox: false, ...session } : { sandbox: true });
    } catch (e) {
      console.error("whop-chat:", e);
      return Response.json({ error: (e as Error).message }, { status: 502 });
    }
  }

  const { businessId, orderId } = ((await req.json().catch(() => ({}))) ?? {}) as { businessId?: string; orderId?: string };
  const [business, order] = await Promise.all([businessId ? getItem("businesses", businessId) : null, orderId ? getItem("orders", orderId) : null]);
  if (!business || !order || order.businessId !== business.id) return Response.json({ error: "No such order" }, { status: 404 });
  try {
    return Response.json({ channelId: await openBuyerChat(business, order) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
};

export const config: Config = { path: "/api/whop-chat", method: ["GET", "POST"] };
