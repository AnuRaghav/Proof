// Track B owns this file. The reply a business sends; nothing is sent until the owner approves.
// Items, quantities and total come from code (the menu and the headcount). The wording is a template,
// filled from the request: no LLM writes it, so it never promises what the menu doesn't have.
import { createHash } from "node:crypto";
import { foodsOf, foodsWanted, itemsFor } from "./match.mts";
import type { Business, CateringRequest, Draft, MenuItem } from "./model.mts";
import { findPlace } from "./places.mts";

const HOUR = 3_600_000;
const TZ = "America/New_York";
/** Headcount the order assumes when the post doesn't say. The owner sees a warning. */
export const DEFAULT_HEADCOUNT = 12;

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
/** "Bagel platter for 12 (a dozen bagels, 2 cream cheeses)" → "bagel platter for 12" */
const itemName = (m: MenuItem) => {
  const n = m.name.replace(/\s*\(.*?\)\s*/g, " ").trim();
  return n[0].toLowerCase() + n.slice(1);
};
const dayLong = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ });

/** A stable, short id for the public order page link (#/o/<id>). */
export const draftIdFor = (requestId: string, businessId: string) => `d-${createHash("sha256").update(`${requestId}|${businessId}`).digest("hex").slice(0, 16)}`;

/** The order: the cheapest menu item that feeds the group (with the diet, if the menu has it), plus coffee for breakfasts. */
export function suggestOrder(req: CateringRequest, business: Business, now = new Date()): Draft["items"] {
  const headcount = req.wants.headcount ?? DEFAULT_HEADCOUNT;
  const hoursLeft = req.wants.eventAt ? (Date.parse(req.wants.eventAt) - now.getTime()) / HOUR : Infinity;
  const wanted = foodsWanted(req);
  const makes = foodsOf(business);
  const shared = wanted.filter((g) => makes.has(g));

  const isCoffee = (m: MenuItem) => /coffee|espresso/i.test(m.name);
  let choices = itemsFor(business, shared).filter((m) => m.noticeHours <= hoursLeft && (shared.includes("coffee") || !isCoffee(m)));
  if (!choices.length) choices = business.menu.filter((m) => !isCoffee(m));
  if (!choices.length) return [];
  // An item that meets every diet asked for, if the menu has one (vegan sushi → the veggie platter).
  const fitsDiets = (m: MenuItem) => req.wants.diets.every((d) => m.diets.includes(d));
  if (req.wants.diets.length) {
    const withDiets = choices.filter(fitsDiets);
    const anywhere = business.menu.filter((m) => fitsDiets(m) && !isCoffee(m) && m.noticeHours <= hoursLeft);
    if (withDiets.length) choices = withDiets;
    else if (anywhere.length) choices = anywhere;
  }

  const cost = (m: MenuItem) => Math.ceil(headcount / m.serves) * m.priceCents;
  const main = [...choices].sort((a, b) => cost(a) - cost(b) || b.serves - a.serves)[0];
  const items = [{ menuItemId: main.id, quantity: Math.ceil(headcount / main.serves) }];

  const coffee = business.menu.find((m) => isCoffee(m) && m.noticeHours <= hoursLeft);
  if (coffee && main.id !== coffee.id && /breakfast|brunch|morning|coffee/i.test(`${req.wants.food ?? ""} ${req.text}`))
    items.push({ menuItemId: coffee.id, quantity: Math.ceil(headcount / coffee.serves) });

  // Reach the minimum order with more of the main item.
  const price = new Map(business.menu.map((m) => [m.id, m.priceCents]));
  const total = () => items.reduce((s, i) => s + price.get(i.menuItemId)! * i.quantity, 0);
  while (total() < business.minOrderCents) items[0].quantity++;
  return items;
}

/** The reply, from the business, with the suggested order and its total. The checkout link is added on approval. */
export function draftReply(req: CateringRequest, business: Business, now = new Date()): Draft {
  const items = suggestOrder(req, business, now);
  const menu = new Map(business.menu.map((m) => [m.id, m]));
  const totalCents = items.reduce((s, i) => s + menu.get(i.menuItemId)!.priceCents * i.quantity, 0);
  const id = draftIdFor(req.id, business.id);

  if (!items.length) return { id, message: `Hi! ${business.name} here, we'd love to help with this. What would you like?`, items: [], totalCents: 0, status: "drafted" };

  const text = `${req.wants.food ?? ""} ${req.text}`;
  const place = findPlace(req.wants.place) ?? findPlace(req.text);
  const headcount = req.wants.headcount;
  const order = items.map((i) => `${i.quantity} × ${itemName(menu.get(i.menuItemId)!)}`).join(" and ");
  const meal = /breakfast/i.test(text) ? "breakfast" : /brunch/i.test(text) ? "brunch" : /lunch/i.test(text) ? "lunch" : "catering";

  const parts: string[] = [];
  parts.push(/\b(shiva|funeral|memorial|wake|passed away|loss)\b/i.test(text) ? "Hi, we're so sorry for your loss." : "Hi!");
  parts.push(`${business.name} in ${business.location.label} here${place && place.name !== business.location.label ? `, close to ${place.name}` : ""}.`);
  const forWho = headcount ? ` for ${headcount}` : "";
  const when = req.wants.eventAt ? ` on ${dayLong(req.wants.eventAt)}` : "";
  parts.push(`We can do ${meal}${forWho}${when}: ${order}, ${dollars(totalCents)}.`);

  const chosen = items.map((i) => menu.get(i.menuItemId)!);
  const missing = req.wants.diets.filter((d) => !chosen.some((m) => m.diets.includes(d)));
  if (missing.length) parts.push(`We don't have ${missing.join(" or ")} options on our menu, so tell us if that's a problem.`);
  if (!headcount) parts.push(`That's sized for about ${DEFAULT_HEADCOUNT}; tell us how many and we'll adjust.`);
  parts.push(req.wants.eventAt ? "You can order and pay here:" : "Tell us the date, or order and pay here:");

  return { id, message: parts.join(" "), items, totalCents, status: "drafted" };
}
