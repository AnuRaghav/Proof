// Track B owns this file. The owner's decision on a draft. Nothing reaches a buyer without "approve".
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { ownedBusiness } from "../lib/auth.mts";
import type { Decision, RequestForBusiness } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { getItem, putItem } from "../lib/store.mts";
import { createCheckout } from "../lib/whop.mts";

const DecisionSchema = z.object({
  requestId: z.string().min(1),
  businessId: z.string().min(1),
  action: z.enum(["approve", "edit", "decline", "sent"]),
  message: z.string().min(1).optional(),
}) satisfies z.ZodType<Decision>;

// POST /api/decide  body: Decision  →  RequestForBusiness
//   approve: drafted → approved, creates the checkout link (whop.mts)
//   edit:    changes the message of a draft not yet approved
//   decline: drafted → declined
//   sent:    approved → sent, once the owner has posted the reply themselves
export default async (req: Request) => {
  await ensureSeed();
  const parsed = DecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });
  const { requestId, businessId, action, message } = parsed.data;

  const owned = await ownedBusiness(req, businessId);
  if (owned instanceof Response) return owned;
  const [request, business] = [await getItem("requests", requestId), owned];
  const match = request?.matches.find((m) => m.businessId === businessId);
  const draft = match?.draft;
  if (!request || !business || !match || !draft) return Response.json({ error: "No draft for that request and business" }, { status: 404 });

  const now = new Date().toISOString();
  const refuse = (why: string) => Response.json({ error: why }, { status: 409 });

  if (action === "edit") {
    if (draft.status !== "drafted") return refuse("Only a draft that isn't approved yet can be edited");
    if (!message) return Response.json({ error: "An edit needs the new message" }, { status: 400 });
    draft.message = message;
  } else if (action === "approve") {
    if (draft.status !== "drafted") return refuse(`This draft is already ${draft.status}`);
    if (request.status === "expired") return refuse("This request has expired: the event or the story has gone");
    draft.paymentUrl = (await createCheckout(draft, business)).url;
    Object.assign(draft, { status: "approved", approvedBy: "app", decidedAt: now });
  } else if (action === "decline") {
    if (draft.status !== "drafted") return refuse(`This draft is already ${draft.status}`);
    Object.assign(draft, { status: "declined", decidedAt: now });
  } else {
    if (draft.status !== "approved") return refuse("Only an approved draft can be marked sent");
    draft.status = "sent";
  }

  const saved = await putItem("requests", request);
  const { matches, ...rest } = saved;
  return Response.json({ request: rest, match: matches.find((m) => m.businessId === businessId)! } satisfies RequestForBusiness);
};

export const config: Config = { path: "/api/decide", method: "POST" };
