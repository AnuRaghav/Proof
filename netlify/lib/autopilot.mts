// Autopilot: runs the catering lifecycle for a business on the owner's standing approval, within the limits
// they set (Business.autopilot). It approves replies that fit, confirms paid orders in the buyer's chat and
// answers routine buyer questions. Anything outside the limits becomes "Needs you" and alerts the owner.
// Rules live here in code, so what it will and won't do is predictable and tested.
import { decide } from "./decisions.mts";
import type { Activity, AutopilotSettings, Business, CateringRequest, Draft, Match, Order, OrderThread } from "./model.mts";
import { getStore } from "@netlify/blobs";
import { messageBuyer, pushOwner } from "./whop.mts";
import { getItem, listItems, putItem } from "./store.mts";

export const DEFAULT_SETTINGS: AutopilotSettings = { on: false, maxOrderCents: 30_000, approveReplies: true, confirmOrders: true, answerQuestions: true };
export const settingsOf = (b: Business): AutopilotSettings => ({ ...DEFAULT_SETTINGS, ...b.autopilot });

const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const nyDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// ---- Replies ----

/** Why Autopilot won't approve this draft by itself, or null when it fits the owner's limits. */
export function holdReason(business: Business, request: CateringRequest, match: Match & { draft: Draft }, now = Date.now()): string | null {
  const s = settingsOf(business);
  const d = match.draft;
  if (request.status === "expired") return "the request has expired";
  if (d.totalCents > s.maxOrderCents) return `${money(d.totalCents)} is over your ${money(s.maxOrderCents)} limit`;
  if (match.warnings?.length) return match.warnings[0];
  if (request.wants.diets.length) return `they asked for ${request.wants.diets.join(", ")}`;
  const menu = new Map(business.menu.map((m) => [m.id, m]));
  if (d.items.some((i) => !menu.has(i.menuItemId))) return "it offers something not on your menu";
  if (request.wants.eventAt) {
    const hours = (Date.parse(request.wants.eventAt) - now) / 3_600_000;
    const need = Math.max(business.minNoticeHours, ...d.items.map((i) => menu.get(i.menuItemId)?.noticeHours ?? 0));
    if (hours < need) return `only ${Math.max(0, Math.floor(hours))} hours' notice (you need ${need})`;
    if (business.blockedDates.includes(nyDate(request.wants.eventAt))) return "that date is blocked";
  }
  return null;
}

const describeRequest = (r: CateringRequest) => `${r.wants.food ?? "catering"}${r.wants.headcount ? ` for ${r.wants.headcount}` : ""}${r.wants.place ? ` in ${r.wants.place}` : ""}`;

/** Approves every waiting draft that fits; holds the rest for the owner (once each). */
export async function approveWaiting(business: Business, now = new Date()): Promise<{ approved: number; held: number }> {
  let approved = 0;
  let held = 0;
  for (const request of await listItems("requests")) {
    const match = request.matches.find((m) => m.businessId === business.id);
    if (!match?.draft || match.draft.status !== "drafted" || request.status === "expired") continue;
    const reason = holdReason(business, request, match as Match & { draft: Draft }, now.getTime());
    if (reason) {
      if (await log(business, { id: `held-${request.id}`, kind: "held", text: `Held a ${money(match.draft.totalCents)} reply (${describeRequest(request)}): ${reason}.`, href: "#/leads", needsYou: true }, now)) {
        held++;
        await pushOwner(business, { title: "A reply needs you", content: `Autopilot held a reply: ${reason}.`, restPath: "/autopilot" });
      }
      continue;
    }
    const done = await decide(request, business, "approve", { by: "autopilot" });
    if (!done.ok) continue;
    approved++;
    await log(business, { id: `approved-${request.id}`, kind: "approved", text: `Approved a ${money(match.draft.totalCents)} reply (${describeRequest(request)}). Paste it on their post.`, href: "#/leads", needsYou: true }, now);
  }
  return { approved, held };
}

// ---- Orders and messages ----

/** The confirmation a paying buyer gets in their order chat. Facts from the order only. */
export function confirmationFor(business: Business, order: Order): string {
  const names = new Map(business.menu.map((m) => [m.id, m.name]));
  const items = order.items.map((i) => `${i.quantity} × ${names.get(i.menuItemId) ?? i.menuItemId}`).join(", ");
  const where = order.fulfilment === "pickup" ? `ready for pickup in ${business.location.label}` : "delivered to you";
  return `Thanks for your order! We've got ${items}, ${where} on ${when(order.eventAt)}. If anything changes, reply here. — ${business.name}`;
}

/** A routine answer from the order and the shop's details, or null when it should go to the owner. */
export function answerFor(business: Business, order: Order, question: string): string | null {
  const q = question.toLowerCase();
  const names = new Map(business.menu.map((m) => [m.id, m]));
  // Anything about changing, cancelling, refunds, complaints or allergies goes to a person.
  if (/(cancel|refund|change|move|reschedul|wrong|late|missing|complain|allerg|sick|nut|peanut|sesame|dairy|celiac)/.test(q)) return null;
  if (/(when|what time|pick ?up|ready|deliver)/.test(q))
    return order.fulfilment === "pickup"
      ? `Your order is for ${when(order.eventAt)}, for pickup at ${business.name} in ${business.location.label}.`
      : `Your order is for ${when(order.eventAt)}, and we'll deliver it then. Reply with the address and a contact for the day if you haven't yet.`;
  if (/(where|address|location)/.test(q)) return `${business.name} is in ${business.location.label}. Your order is for ${order.fulfilment} on ${when(order.eventAt)}.`;
  if (/(what('s| is)? in|include|come with|how many|serve|feed)/.test(q)) {
    const lines = order.items.map((i) => {
      const m = names.get(i.menuItemId);
      return m ? `${i.quantity} × ${m.name} (feeds about ${m.serves * i.quantity})` : null;
    });
    return lines.every(Boolean) ? `Your order: ${lines.join(", ")}.` : null;
  }
  if (/(total|how much|price|paid|balance|owe)/.test(q))
    return order.deposit && order.deposit.balance.status !== "paid"
      ? `Your order is ${money(order.totalCents)}. You paid a ${money(order.deposit.cents)} deposit; ${business.name} will bill the ${money(order.deposit.balance.cents)} balance before the event.`
      : `Your order is ${money(order.totalCents)}, paid in full. Thank you!`;
  return null;
}

/** Writes the owner's side of a sandbox order thread. Live orders go through Whop (sendLive). */
async function postSandbox(order: Order, text: string) {
  const old = await getItem("messages", order.id);
  const thread: OrderThread = { id: order.id, businessId: order.businessId, messages: [...(old?.messages ?? []), { from: "owner", text, at: new Date().toISOString() }], sandbox: true };
  await putItem("messages", thread);
}

/** Sends one message as the business: sandbox thread, or the order's Whop chat. */
async function say(business: Business, order: Order, text: string) {
  if (order.sandbox) return postSandbox(order, text);
  await messageBuyer(business, order, text);
}

/** Confirms paid orders (paid since Autopilot was turned on) in the buyer's chat, once each. */
export async function confirmPaid(business: Business, now = new Date()): Promise<number> {
  const s = settingsOf(business);
  if (!s.confirmOrders) return 0;
  let n = 0;
  for (const order of await listItems("orders")) {
    if (order.businessId !== business.id || order.status !== "paid" || !order.paidAt) continue;
    if (s.onSince && order.paidAt < s.onSince) continue;
    if (await getItem("activity", `confirmed-${order.id}`)) continue;
    if (!order.sandbox && !order.whopUserId) continue;
    try {
      await say(business, order, confirmationFor(business, order));
    } catch (e) {
      console.error(`autopilot: couldn't confirm ${order.id}`, e);
      continue;
    }
    await log(business, { id: `confirmed-${order.id}`, kind: "confirmed", text: `Confirmed a ${money(order.totalCents)} order for ${when(order.eventAt)} in the buyer's chat.`, href: `#/orders/${order.id}` }, now);
    n++;
  }
  return n;
}

/** Answers the buyer's latest message if it's routine; otherwise hands it to the owner. */
export async function handleBuyerMessage(business: Business, order: Order, text: string, now = new Date()): Promise<"answered" | "handed_off" | "off"> {
  const s = settingsOf(business);
  if (!s.on || !s.answerQuestions) return "off";
  // "Thanks!" needs neither an answer nor the owner.
  if (/^(thanks|thank you|thx|ok|okay|great|perfect|sounds good|awesome)[.!🙏 ]*$/i.test(text.trim())) return "answered";
  const answer = answerFor(business, order, text);
  const quote = text.length > 80 ? `${text.slice(0, 77)}…` : text;
  if (answer) {
    await say(business, order, answer);
    await log(business, { id: `answered-${order.id}-${now.getTime().toString(36)}`, kind: "answered", text: `Answered a buyer who asked "${quote}"`, href: `#/orders/${order.id}` }, now);
    return "answered";
  }
  await log(business, { id: `handoff-${order.id}-${now.getTime().toString(36)}`, kind: "handed_off", text: `A buyer wrote "${quote}" and needs you to answer.`, href: `#/orders/${order.id}`, needsYou: true }, now);
  await pushOwner(business, { title: "A buyer needs you", content: quote, restPath: `/orders/${order.id}` });
  return "handed_off";
}

// ---- Runs and the activity log ----

/** Saves an activity once (by id). Returns false when it was already logged. */
async function log(business: Business, a: Omit<Activity, "businessId" | "at" | "sandbox">, now: Date): Promise<boolean> {
  if (await getItem("activity", a.id)) return false;
  await putItem("activity", { ...a, businessId: business.id, at: now.toISOString(), ...(business.sandbox && { sandbox: true }) });
  return true;
}

/** One pass over a business: approve what fits, confirm new paid orders. Buyer messages are handled as they arrive. */
export async function runAutopilot(business: Business, now = new Date()) {
  const s = settingsOf(business);
  if (!s.on) return { approved: 0, held: 0, confirmed: 0 };
  const replies = s.approveReplies ? await approveWaiting(business, now) : { approved: 0, held: 0 };
  const confirmed = await confirmPaid(business, now);
  await runs().setJSON(business.id, { at: now.toISOString() });
  return { ...replies, confirmed };
}

const runs = () => getStore({ name: "autopilot-runs", consistency: "strong" });
export const lastRun = async (businessId: string) => ((await runs().get(businessId, { type: "json" })) as { at: string } | null)?.at;

export async function runAll(now = new Date()) {
  for (const b of await listItems("businesses")) if (b.autopilot?.on) await runAutopilot(b, now).catch((e) => console.error(`autopilot ${b.id}:`, e));
}

/**
 * Settles "Needs you" items whose job is done: a held or approved reply the owner has since decided or posted,
 * or a handed-off message the owner has since answered in the sandbox thread.
 */
export async function settle(business: Business, items: Activity[]): Promise<Activity[]> {
  const out: Activity[] = [];
  for (const a of items) {
    let done = false;
    if (a.kind === "held" || a.kind === "approved") {
      const request = await getItem("requests", a.id.replace(/^(held|approved)-/, ""));
      const status = request?.matches.find((m) => m.businessId === business.id)?.draft?.status;
      done = !status || (a.kind === "held" ? status !== "drafted" : status !== "approved") || request?.status === "expired";
    } else if (a.kind === "handed_off") {
      const orderId = a.href?.replace("#/orders/", "") ?? "";
      const thread = await getItem("messages", orderId);
      const last = thread?.messages.at(-1);
      done = Boolean(last && last.from === "owner" && last.at > a.at);
    }
    if (done) await putItem("activity", { ...a, resolved: true });
    else out.push(a);
  }
  return out;
}
