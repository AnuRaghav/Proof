// Autopilot (the Autopilot page): its settings, a run on demand, and the lifecycle view.
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { ownedBusiness } from "../lib/auth.mts";
import { lastRun, runAutopilot, settingsOf, settle } from "../lib/autopilot.mts";
import type { AutopilotDecision, AutopilotView, Business } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { getItem, listItems, putItem } from "../lib/store.mts";

const DAY = 86_400_000;
const id = z.string().min(1);
const DecisionSchema = z.union([
  z.object({
    businessId: id,
    action: z.literal("settings"),
    settings: z.object({
      on: z.boolean(),
      maxOrderCents: z.number().int().min(0).max(10_000_000),
      approveReplies: z.boolean(),
      confirmOrders: z.boolean(),
      answerQuestions: z.boolean(),
    }),
  }),
  z.object({ businessId: id, action: z.literal("run") }),
  z.object({ businessId: id, action: z.literal("resolve"), activityId: id }),
]) satisfies z.ZodType<AutopilotDecision>;

async function view(business: Business): Promise<AutopilotView> {
  const since = Date.now() - 30 * DAY;
  const [requests, orders, activity] = await Promise.all([listItems("requests"), listItems("orders"), listItems("activity")]);
  const mine = activity.filter((a) => a.businessId === business.id).sort((a, b) => b.at.localeCompare(a.at));
  const drafts = requests.flatMap((r) => {
    const d = r.matches.find((m) => m.businessId === business.id)?.draft;
    return d ? [{ r, d }] : [];
  });
  const myOrders = orders.filter((o) => o.businessId === business.id && o.status !== "refunded");
  const confirmed = new Set(mine.filter((a) => a.kind === "confirmed").map((a) => a.id.replace("confirmed-", "")));
  return {
    settings: settingsOf(business),
    lifecycle: {
      found: drafts.filter(({ r }) => Date.parse(r.foundAt) >= since).length,
      waiting: drafts.filter(({ r, d }) => d.status === "drafted" && r.status !== "expired").length,
      readyToPost: drafts.filter(({ d }) => d.status === "approved").length,
      replied: drafts.filter(({ r, d }) => d.status === "sent" && Date.parse(r.foundAt) >= since).length,
      paid: myOrders.filter((o) => o.status === "paid" || o.status === "ready").length,
      confirmed: myOrders.filter((o) => (o.status === "paid" || o.status === "ready") && confirmed.has(o.id)).length,
      done: myOrders.filter((o) => o.status === "done" && Date.parse(o.eventAt) >= since).length,
    },
    needsYou: await settle(business, mine.filter((a) => a.needsYou && !a.resolved)),
    activity: mine.slice(0, 40),
    lastRun: await lastRun(business.id),
  };
}

// GET  /api/autopilot?business=…   → AutopilotView
// POST /api/autopilot  body: AutopilotDecision → AutopilotView
export default async (req: Request) => {
  await ensureSeed();
  if (req.method === "GET") {
    const business = await getItem("businesses", new URL(req.url).searchParams.get("business") ?? "");
    if (!business) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });
    return Response.json(await view(business));
  }
  const parsed = DecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const d = parsed.data;
  const owned = await ownedBusiness(req, d.businessId);
  if (owned instanceof Response) return owned;
  let business = owned;

  if (d.action === "settings") {
    const was = settingsOf(business);
    const onSince = d.settings.on ? (was.on && was.onSince ? was.onSince : new Date().toISOString()) : undefined;
    business = await putItem("businesses", { ...business, autopilot: { ...d.settings, ...(onSince && { onSince }) } });
    if (d.settings.on) await runAutopilot(business);
  } else if (d.action === "run") {
    if (!settingsOf(business).on) return Response.json({ error: "Turn Autopilot on first." }, { status: 409 });
    await runAutopilot(business);
  } else {
    const a = await getItem("activity", d.activityId);
    if (!a || a.businessId !== business.id) return Response.json({ error: "No such item" }, { status: 404 });
    await putItem("activity", { ...a, resolved: true });
  }
  return Response.json(await view(business));
};

export const config: Config = { path: "/api/autopilot", method: ["GET", "POST"] };
