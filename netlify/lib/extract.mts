// Track A owns this file. Turns a public post into a CateringRequest, or drops it.
// String's extractor reads the post (POST /v1/fetch with a jsonSchema) and fills in what the person
// wants; code then checks the answer and builds the request. Only the post text and link are kept.
import { createHash } from "node:crypto";
import type { CateringRequest, RawPost } from "./model.mts";
import { buildSeed, nyDate, nyTime } from "./seed.mts";
import { isSandbox, stringCall } from "./string.mts";

/** Posts older than this aren't worth extracting: catering is booked about a week ahead. */
const MAX_AGE_DAYS = 14;

/** Stable id from the URL, so the same post is never saved twice. */
export const requestIdFor = (url: string) => `req-${createHash("sha256").update(url.trim().toLowerCase()).digest("hex").slice(0, 16)}`;

/** Cheap check before paying String to read a post: it must talk about food for a group or an event. */
export function looksLikeRequest(post: RawPost, now = new Date()): boolean {
  if (now.getTime() - Date.parse(post.postedAt) > MAX_AGE_DAYS * 86_400_000) return false;
  const t = post.text.toLowerCase();
  const food = /\b(cater(ing|er|ers|ed)?|food for|platters?|trays?|bagels?|pastr(y|ies)|cakes?|sushi|pizza|tacos?|breakfast|lunch|dinner|brunch|dessert|cookies?|boba)\b/.test(t);
  const group = /\b(for (~|about |around |like )?\d{2,4}\b|\d{2,4}\s*(people|ppl|guests|person|pax|kids|employees|attendees)|party|event|office|team|shower|wedding|birthday|meeting|offsite|celebration|shiva|graduation|reception)\b/.test(t);
  const asking = /\?|\b(looking for|need|recommend|recs?|suggestions?|anyone know|who (can|does|caters)|where (can|to))\b/.test(t);
  return food && group && asking && !sellerOrHiring(t) && !wantsSomethingElse(t);
}

/** Looking for a venue, not food: String's extractor says yes to these even when told not to (2026-12-12). */
export const wantsSomethingElse = (text: string) =>
  /\b(looking for|need|searching for|recs? for|recommend)\s+(a |an |the )?([\w-]+\s+){0,3}(venue|space|hall|event space|banquet hall|rooftop|loft)\b|\ballows? (for )?outside (catering|food|caterers?)\b|\bbyo(b|f)? (catering|caterer)\b/i.test(text);

/** Posts by caterers selling, or by anyone hiring staff: String's extractor has let these through (2026-12-12). */
export const sellerOrHiring = (text: string) =>
  /\b(now hiring|we('re| are)? hiring|hiring (for|servers|staff)|looking for (servers|bartenders|staff|chefs|cooks|event (staff|captains))|we cater|we offer|our (catering|menu|services)|book (us|now)|dm (me|us) (for|to book)|accepting (catering )?orders|looking for (reoccurring|recurring|new) (catering )?(clients|customers|catering))\b/i.test(text);

/** What String's extractor fills in. Descriptions are its instructions. */
export const REQUEST_SCHEMA = {
  type: "object",
  properties: {
    isCateringRequest: {
      type: "boolean",
      description:
        "True only if the author is asking someone to cater or supply food for a group or event that hasn't happened yet. False for reviews, jokes, news, a business advertising itself, a past event, or someone who already chose a caterer. Also false when they are looking for something other than food (a venue, staff, a courier, rentals, a job), even if catering is mentioned, e.g. 'a venue that allows outside catering'.",
    },
    inNewYorkArea: {
      type: "boolean",
      description: "True if the event is in New York City or its suburbs (Westchester, Long Island, northern New Jersey). False if it's clearly elsewhere.",
    },
    food: { type: ["string", "null"], description: "What food or cuisine they want, in a few words, e.g. 'breakfast catering', 'birthday cake', 'African or Jamaican food'." },
    headcount: { type: ["integer", "null"], description: "How many people the food is for, e.g. 12 for 'a party of 12 people'." },
    eventDate: { type: ["string", "null"], description: "The event's date as YYYY-MM-DD, worked out from the post and when it was posted. Null if unknown." },
    eventTime: { type: ["string", "null"], description: "The event's start time as HH:MM (24h), if stated." },
    place: { type: ["string", "null"], description: "Neighbourhood, venue or city, e.g. 'Union Square', 'Astoria'." },
    diets: { type: "array", items: { type: "string" }, description: "Dietary restrictions only: vegetarian, vegan, gluten-free, kosher, halal, nut-free, dairy-free. Cuisines are not diets; put them in food." },
    budgetDollars: { type: ["number", "null"], description: "Total budget in US dollars, if stated." },
    likelihood: { type: "number", description: "0 to 1: how likely this post is to turn into a paid catering order for a local business." },
  },
  required: ["isCateringRequest", "inNewYorkArea", "diets", "likelihood"],
} as const;

export type Extracted = {
  isCateringRequest: boolean;
  /** Missing counts as yes: only a clear "elsewhere" drops a post. */
  inNewYorkArea?: boolean;
  food?: string | null;
  headcount?: number | null;
  eventDate?: string | null;
  eventTime?: string | null;
  place?: string | null;
  diets: string[];
  budgetDollars?: number | null;
  likelihood: number;
};

/** Ask String's extractor to read the post. Null when String couldn't fill the schema. */
export async function extractWithString(post: RawPost): Promise<Extracted | null> {
  const res = await stringCall<any>("/fetch", { url: post.url, jsonSchema: REQUEST_SCHEMA }, 60_000);
  // Success is the bare object; a fallback carries extracted: false and the page instead.
  if (res?.extracted === false || typeof res?.isCateringRequest !== "boolean") {
    console.warn(`extract: String couldn't read ${post.url} (${res?.reason ?? "no schema output"})`);
    return null;
  }
  return res as Extracted;
}

// String's extractor is reliable for the yes/no and for numbers, less so for text (tried 2026-12-12:
// food came back null or ",", cuisines landed in diets). Code cleans its text and fills gaps from the post.

const DIETS: Record<string, string> = {
  vegetarian: "vegetarian", veggie: "vegetarian", vegan: "vegan", "gluten-free": "gluten-free", "gluten free": "gluten-free", gf: "gluten-free",
  kosher: "kosher", halal: "halal", "nut-free": "nut-free", "nut free": "nut-free", "dairy-free": "dairy-free", "dairy free": "dairy-free",
};
const FOODS = ["sushi", "bagels", "pizza", "tacos", "cake", "cupcakes", "cookies", "pastries", "doughnuts", "donuts", "boba", "sandwiches", "dumplings", "bbq", "breakfast", "brunch", "lunch", "dinner", "dessert"];

/** Text from the extractor, or undefined if it's junk ("," "null" "n/a" ""). */
const cleanText = (s?: string | null) => {
  const t = s?.trim().replace(/^[,;:\s]+|[,;:\s]+$/g, "");
  return t && /[a-z]/i.test(t) && !/^(null|none|n\/a|unknown|not (stated|specified|mentioned))$/i.test(t) ? t.slice(0, 120) : undefined;
};

/** "party of 12 people", "for ~30", "40 guests" → the number. */
export function headcountFrom(text: string): number | undefined {
  const m = text.match(/\b(\d{1,4})\s*(\+\s*)?(people|ppl|guests|persons?|pax|kids|employees|attendees|folks)\b/i) ?? text.match(/\b(?:for|of)\s*(?:~|about |around |like |roughly )?(\d{1,4})\b(?!\s*(?:am|pm|th|st|nd|rd|%|\$|dollars|bucks|mins?|minutes|hours?|days?|weeks?))/i);
  const n = m ? Number(m[1]) : NaN;
  return n >= 2 && n <= 5000 ? n : undefined;
}

/** The first food word in the post, or "catering". */
export const foodFrom = (text: string) => FOODS.find((f) => new RegExp(`\\b${f}\\b`, "i").test(text)) ?? "catering";

/** Code checks String's answer and builds the request. Exported for tests. */
export function buildRequest(post: RawPost, x: Extracted, now = new Date()): CateringRequest | null {
  if (!x.isCateringRequest || x.inNewYorkArea === false) return null;
  const eventAt =
    x.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(x.eventDate)
      ? nyTime(x.eventDate, x.eventTime && /^\d{2}:\d{2}$/.test(x.eventTime) ? x.eventTime : "12:00")
      : undefined;
  // The event has passed: nothing to win.
  if (eventAt && x.eventDate! < nyDate(now)) return null;

  // Diets from a known list; anything else String put there is a cuisine.
  const diets = new Set<string>();
  const cuisines: string[] = [];
  for (const d of x.diets ?? []) {
    const known = DIETS[d.toLowerCase().trim()];
    if (known) diets.add(known);
    else if (cleanText(d)) cuisines.push(cleanText(d)!);
  }
  const food = cleanText(x.food) ?? (cuisines.length ? `${cuisines.join(", ")} food` : foodFrom(post.text));
  const headcount = Number.isInteger(x.headcount) && x.headcount! >= 2 && x.headcount! <= 5000 ? x.headcount! : headcountFrom(post.text);

  return {
    id: requestIdFor(post.url),
    source: post.source,
    url: post.url,
    postedAt: post.postedAt,
    foundAt: now.toISOString(),
    text: post.text.slice(0, 2000),
    wants: {
      food,
      headcount,
      eventAt,
      place: cleanText(x.place),
      diets: [...diets],
      budgetCents: typeof x.budgetDollars === "number" && x.budgetDollars > 0 ? Math.round(x.budgetDollars * 100) : undefined,
    },
    score: Math.min(1, Math.max(0, Number(x.likelihood) || 0)),
    status: "found",
    matches: [],
  };
}

/**
 * Decide whether a post is a real catering request and pull out what the person wants.
 * Status "found" with no matches: matching is Track B's.
 * Sandbox (no STRING_API_KEY): recognises the seed's demo posts by URL; anything else is null.
 */
export async function toRequest(post: RawPost, now = new Date()): Promise<CateringRequest | null> {
  if (isSandbox()) {
    const seeded = buildSeed(now).requests.find((r) => r.url === post.url);
    return seeded ? { ...seeded, postedAt: post.postedAt, foundAt: now.toISOString(), status: "found", matches: [] } : null;
  }
  if (!looksLikeRequest(post, now)) return null;
  const x = await extractWithString(post);
  return x ? buildRequest(post, x, now) : null;
}
