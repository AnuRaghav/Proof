// Track B owns this file. Matching rules live in code so they are predictable and testable.
import type { Business, CateringRequest, Match, MenuItem } from "./model.mts";
import { findPlace, milesBetween } from "./places.mts";

const HOUR = 3_600_000;
const TZ = "America/New_York";

// ---- Food words ----

/** Groups of words that mean the same food. The first word is how reasons and warnings name it. */
const FOODS: string[][] = [
  ["bagels", "bagel"],
  ["doughnuts", "doughnut", "donuts", "donut"],
  ["sandwiches", "sandwich", "wraps", "wrap", "hoagies", "heroes", "subs"],
  ["coffee", "espresso"],
  ["pastries", "pastry", "croissants", "croissant", "muffins", "muffin", "scones"],
  ["cakes", "cake", "cupcakes", "cupcake"],
  ["cookies", "cookie", "brownies", "brownie"],
  ["bread", "breads", "challah"],
  ["breakfast", "brunch"],
  ["sushi", "hand rolls", "hand roll", "maki", "sashimi", "japanese"],
  ["pizza", "pizzas"],
  ["tacos", "taco", "burritos", "burrito", "mexican"],
  ["bbq", "barbecue", "barbeque"],
  ["dumplings", "dumpling", "dim sum", "chinese"],
  ["thai"], ["indian", "curry"], ["italian", "pasta"], ["mediterranean", "falafel", "hummus"],
  ["african"], ["jamaican", "caribbean"], ["korean"], ["vietnamese", "pho", "banh mi"],
  ["boba", "bubble tea"], ["salads", "salad"], ["desserts", "dessert", "sweets"],
];
/** Groups named after a cuisine: shown as "African food", not "african". */
const CUISINES = new Set(["thai", "indian", "italian", "mediterranean", "african", "jamaican", "korean", "vietnamese"]);
/** Groups named after a dish that people call by the cuisine. */
const SAID_AS: Record<string, string> = { tacos: "Mexican food", dumplings: "Chinese food" };

/** "makes bagels and coffee", "makes African and Jamaican food", "makes sushi" */
export function makesReason(groups: string[]): string {
  const shown = groups.filter((g) => g !== "breakfast").slice(0, 2);
  if (!shown.length) return "makes breakfast catering";
  if (shown.every((g) => CUISINES.has(g))) return `makes ${shown.map((g) => g[0].toUpperCase() + g.slice(1)).join(" and ")} food`;
  return `makes ${shown.map((g) => SAID_AS[g] ?? (CUISINES.has(g) ? `${g[0].toUpperCase()}${g.slice(1)} food` : g)).join(" and ")}`;
}

/** Groups a bakery makes even if its menu doesn't list each one. */
const BAKERY_FOODS = ["pastries", "cakes", "cookies", "bread", "desserts", "breakfast"];

const wordRe = (w: string) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
const groupsIn = (text: string) => FOODS.filter((g) => g.some((w) => wordRe(w).test(text))).map((g) => g[0]);

/** The food groups a business makes, from its cuisines and menu. */
export function foodsOf(business: Business): Set<string> {
  const text = [...business.cuisines, ...business.menu.map((m) => m.name)].join(" · ");
  const groups = new Set(groupsIn(text));
  if (business.cuisines.some((c) => /bakery|bakeries/i.test(c))) BAKERY_FOODS.forEach((g) => groups.add(g));
  return groups;
}

/** The food groups a request asks for. Meals ("lunch", "dinner", "party food") name no food. */
export const foodsWanted = (req: Pick<CateringRequest, "wants" | "text">) => {
  const fromWants = groupsIn(req.wants.food ?? "");
  return fromWants.length ? fromWants : groupsIn(req.text);
};

/** Items that meet a diet: those of the wanted food first, else anything else on the menu but drinks. */
export function itemsWithDiet(business: Business, groups: string[], diet: string): MenuItem[] {
  const own = itemsFor(business, groups).filter((m) => m.diets.includes(diet));
  return own.length ? own : business.menu.filter((m) => m.diets.includes(diet) && !/coffee|espresso|tea\b/i.test(m.name));
}

/** Menu items named for one of these food groups (none if no item is). */
export function itemsNamed(business: Business, groups: string[]): MenuItem[] {
  const words = FOODS.filter((g) => groups.includes(g[0])).flat();
  return business.menu.filter((m) => words.some((w) => wordRe(w).test(m.name)));
}

/** Menu items that serve one of these food groups (all of the menu if none does). */
export function itemsFor(business: Business, groups: string[]): MenuItem[] {
  const words = FOODS.filter((g) => groups.includes(g[0])).flat();
  const hits = business.menu.filter((m) => words.some((w) => wordRe(w).test(m.name)));
  return hits.length ? hits : business.menu;
}

// ---- Dates ----

/** YYYY-MM-DD in New York. */
const nyDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
/** "Dec 18" */
export const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ });

// ---- Matching ----

export type MatchCheck = { ok: true; match: Match } | { ok: false; why: string };

/**
 * One business against one request. Hard checks fail the match: makes that food, within the delivery
 * radius, enough notice, not a blocked date, and a budget that reaches the minimum order. What can't be
 * checked or met (no date in the post, a diet not on the menu) becomes a warning, not a failure.
 */
export function checkBusiness(req: CateringRequest, business: Business, now = new Date()): MatchCheck {
  const reasons: string[] = [];
  const warnings: string[] = [];
  let score = 0.9;

  // Food
  const wanted = foodsWanted(req);
  const makes = foodsOf(business);
  const shared = wanted.filter((g) => makes.has(g));
  if (wanted.length && !shared.length) return { ok: false, why: `doesn't make ${wanted.join(" or ")}` };
  if (shared.length) reasons.push(makesReason(shared));
  else {
    reasons.push("open catering request");
    warnings.push("they didn't say what food");
    score -= 0.2;
  }

  // Place
  const place = findPlace(req.wants.place) ?? findPlace(req.text);
  if (place) {
    const miles = milesBetween(place.at, business.location);
    if (miles > business.deliveryRadiusMiles) return { ok: false, why: `${place.name} is ${miles.toFixed(1)} mi away (radius ${business.deliveryRadiusMiles} mi)` };
    reasons.push(miles < 0.5 ? `in ${place.name}` : `${miles.toFixed(1)} mi away`);
    score -= 0.1 * (miles / Math.max(1, business.deliveryRadiusMiles));
  }

  // Date
  const eventAt = req.wants.eventAt;
  if (eventAt) {
    const hours = (Date.parse(eventAt) - now.getTime()) / HOUR;
    if (hours < 0) return { ok: false, why: "the event has passed" };
    if (hours < business.minNoticeHours) return { ok: false, why: `needs ${business.minNoticeHours} h notice, has ${Math.floor(hours)} h` };
    if (business.blockedDates.includes(nyDay(eventAt))) return { ok: false, why: `not taking catering on ${shortDay(eventAt)}` };
    reasons.push(`free ${shortDay(eventAt)}`);
  }
  if (!eventAt && !place) warnings.push("no date or town in the post");
  else if (!eventAt) warnings.push("no date in the post");
  else if (!place) warnings.push("no town in the post");
  if (!eventAt || !place) score -= 0.1;

  // Budget against the minimum order
  if (req.wants.budgetCents !== undefined && req.wants.budgetCents < business.minOrderCents)
    return { ok: false, why: `budget $${req.wants.budgetCents / 100} is under the $${business.minOrderCents / 100} minimum` };

  // Diets
  for (const diet of req.wants.diets) {
    if (!itemsWithDiet(business, shared, diet).length) {
      warnings.push(`no ${diet} ${shared[0] ?? "options"} on the menu`);
      score -= 0.15;
    }
  }

  if (!req.wants.headcount) warnings.push("no headcount in the post");

  return {
    ok: true,
    match: {
      businessId: business.id,
      score: Math.round(Math.min(1, Math.max(0.05, score)) * 100) / 100,
      reasons,
      ...(warnings.length && { warnings }),
    },
  };
}

/** Rank the businesses that could fill a request, best first. Drafts are added by draft.mts. */
export function matchRequest(req: CateringRequest, businesses: Business[], now = new Date()): Match[] {
  return businesses
    .map((b) => checkBusiness(req, b, now))
    .flatMap((c) => (c.ok ? [c.match] : []))
    .sort((a, b) => b.score - a.score);
}

/**
 * A request can't be won any more: the event has passed, or (stories) the story is gone after 24 hours.
 * Requests an owner has already approved or sent a reply for are left alone.
 */
export function hasExpired(req: CateringRequest, now = new Date()): boolean {
  if (req.status !== "found" && req.status !== "matched") return false;
  if (req.matches.some((m) => m.draft && m.draft.status !== "drafted" && m.draft.status !== "declined")) return false;
  const eventGone = req.wants.eventAt !== undefined && Date.parse(req.wants.eventAt) < now.getTime();
  const storyGone = req.source === "social_story" && now.getTime() - Date.parse(req.postedAt) > 24 * HOUR;
  return eventGone || storyGone;
}
