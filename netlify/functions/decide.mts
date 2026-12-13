// Track B owns this file. The owner's decision on a draft. Nothing reaches a buyer without "approve".
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { ownedBusiness } from "../lib/auth.mts";
import type { Decision, RequestForBusiness } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { decide } from "../lib/decisions.mts";
import { getItem } from "../lib/store.mts";

const DecisionSchema = z.object({
  requestId: z.string().min(1),
  businessId: z.string().min(1),
  action: z.enum(["approve", "edit", "decline", "sent"]),
  message: z.string().min(1).optional(),
}) satisfies z.ZodType<Decision>;

// POST /api/decide  body: Decision  →  RequestForBusiness   (the rules are in lib/decisions.mts)
export default async (req: Request) => {
  await ensureSeed();
  const parsed = DecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });
  const { requestId, businessId, action, message } = parsed.data;

  const owned = await ownedBusiness(req, businessId);
  if (owned instanceof Response) return owned;
  const [request, business] = [await getItem("requests", requestId), owned];
  const match = request?.matches.find((m) => m.businessId === businessId);
  if (!request || !business || !match?.draft) return Response.json({ error: "No draft for that request and business" }, { status: 404 });

  const done = await decide(request, business, action, { message, by: "app" });
  if (!done.ok) return Response.json({ error: done.error }, { status: done.status });
  const { matches, ...rest } = done.request;
  return Response.json({ request: rest, match: matches.find((m) => m.businessId === businessId)! } satisfies RequestForBusiness);
};

export const config: Config = { path: "/api/decide", method: "POST" };
