// The buyer's side of the chat about a paid order, on their order page (#/o/<draft>?k=<key>).
// Live: Whop's chat element, signed in as the buyer (a Whop access token for their user), in the business's
// support chat with them: the same chat the owner writes in. Sandbox: the order's thread kept in Proof.
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { BuyerChatView, BuyerReply, OrderThread } from "../lib/model.mts";
import { isBuyerKey } from "../lib/buyer.mts";
import { handleBuyerMessage } from "../lib/autopilot.mts";
import { ensureSeed } from "../lib/seed.mts";
import { findDraft, getItem, putItem } from "../lib/store.mts";
import { isSandbox, openBuyerChat, paidOrderFor, whopAccount, whopApi } from "../lib/whop.mts";

const ReplySchema = z.object({ draftId: z.string().min(1), k: z.string().min(1), text: z.string().trim().min(1).max(5000) }) satisfies z.ZodType<BuyerReply>;

/** The paid order behind a draft, if the key is the buyer's. */
async function buyersOrder(draftId: string, k: string | null) {
  const found = await findDraft(draftId);
  if (!found) return null;
  const business = await getItem("businesses", found.match.businessId);
  if (!business) return null;
  const sandbox = Boolean(business.sandbox || found.request.sandbox || isSandbox());
  if (!isBuyerKey(draftId, sandbox, k)) return null;
  const order = await paidOrderFor(found.request, business.id);
  return order ? { business, order, sandbox: sandbox || Boolean(order.sandbox) } : null;
}

const notFound = () => Response.json({ error: "This chat link isn't active" }, { status: 404 });

// GET  /api/buyer-chat?draft=&k=   BuyerChatView
// POST /api/buyer-chat             BuyerReply (sandbox only): adds the buyer's message to the thread
export default async (req: Request) => {
  await ensureSeed();
  if (req.method === "GET") {
    const params = new URL(req.url).searchParams;
    const found = await buyersOrder(params.get("draft") ?? "", params.get("k"));
    if (!found) return notFound();
    const { business, order, sandbox } = found;
    if (sandbox) {
      const thread = await getItem("messages", order.id);
      return Response.json({ businessName: business.name, sandbox: true, messages: thread?.messages ?? [] } satisfies BuyerChatView);
    }
    const accountId = whopAccount(business);
    if (!accountId || !order.whopUserId)
      return Response.json({ businessName: business.name, sandbox: false, unavailable: `Whop didn't link this order to your account. Reply to ${business.name} where you found them.` } satisfies BuyerChatView);
    try {
      const [channelId, { token }] = await Promise.all([
        openBuyerChat(business, order),
        whopApi<{ token: string }>("/access_tokens", { account_id: accountId, user_id: order.whopUserId, scoped_actions: ["support_chat:read", "support_chat:message:create"] }),
      ]);
      return Response.json({ businessName: business.name, sandbox: false, token, accountId, channelId } satisfies BuyerChatView);
    } catch (e) {
      console.error("buyer-chat: Whop refused", e);
      return Response.json({ businessName: business.name, sandbox: false, unavailable: "The chat couldn't open right now. Try again in a minute." } satisfies BuyerChatView);
    }
  }

  const parsed = ReplySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid message" }, { status: 400 });
  const found = await buyersOrder(parsed.data.draftId, parsed.data.k);
  if (!found) return notFound();
  if (!found.sandbox) return Response.json({ error: "Write in the Whop chat on this page." }, { status: 400 });
  const { order } = found;
  const old = await getItem("messages", order.id);
  const thread: OrderThread = { id: order.id, businessId: order.businessId, messages: [...(old?.messages ?? []), { from: "buyer", text: parsed.data.text, at: new Date().toISOString() }], sandbox: true };
  await putItem("messages", thread);
  // Autopilot answers routine questions and hands the rest to the owner.
  await handleBuyerMessage(found.business, order, parsed.data.text);
  const now = await getItem("messages", order.id);
  return Response.json({ businessName: found.business.name, sandbox: true, messages: now?.messages ?? thread.messages } satisfies BuyerChatView);
};

export const config: Config = { path: "/api/buyer-chat", method: ["GET", "POST"] };
