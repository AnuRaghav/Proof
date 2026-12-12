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
  return food && group && asking;
}

/** What String's extractor fills in. Descriptions are its instructions. */
export const REQUEST_SCHEMA = {
  type: "object",
  properties: {
    isCateringRequest: {
      type: "boolean",
      description:
        "True only if the author is asking someone to cater or supply food for a group or event that hasn't happened yet. False for reviews, jokes, news, a business advertising itself, a past event, or someone who already chose a caterer.",
    },
    food: { type: ["string", "null"], description: "What food they want, in a few words, e.g. 'breakfast catering', 'birthday cake', 'sushi'." },
    headcount: { type: ["integer", "null"], description: "How many people, if stated or clearly implied." },
    eventDate: { type: ["string", "null"], description: "The event's date as YYYY-MM-DD, worked out from the post and when it was posted. Null if unknown." },
    eventTime: { type: ["string", "null"], description: "The event's start time as HH:MM (24h), if stated." },
    place: { type: ["string", "null"], description: "Neighbourhood, venue or city, e.g. 'Union Square', 'Astoria'." },
    diets: { type: "array", items: { type: "string" }, description: "Dietary needs, lowercase: 'vegetarian', 'vegan', 'gluten-free', 'kosher', 'halal', 'nut-free'." },
    budgetDollars: { type: ["number", "null"], description: "Total budget in US dollars, if stated." },
    likelihood: { type: "number", description: "0 to 1: how likely this post is to turn into a paid catering order for a local business." },
  },
  required: ["isCateringRequest", "diets", "likelihood"],
} as const;

export type Extracted = {
  isCateringRequest: boolean;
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

/** Code checks String's answer and builds the request. Exported for tests. */
export function buildRequest(post: RawPost, x: Extracted, now = new Date()): CateringRequest | null {
  if (!x.isCateringRequest) return null;
  const eventAt =
    x.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(x.eventDate)
      ? nyTime(x.eventDate, x.eventTime && /^\d{2}:\d{2}$/.test(x.eventTime) ? x.eventTime : "12:00")
      : undefined;
  // The event has passed: nothing to win.
  if (eventAt && x.eventDate! < nyDate(now)) return null;
  const clean = (s?: string | null) => (s?.trim() ? s.trim().slice(0, 120) : undefined);
  return {
    id: requestIdFor(post.url),
    source: post.source,
    url: post.url,
    postedAt: post.postedAt,
    foundAt: now.toISOString(),
    text: post.text.slice(0, 2000),
    wants: {
      food: clean(x.food),
      headcount: Number.isInteger(x.headcount) && x.headcount! > 0 ? x.headcount! : undefined,
      eventAt,
      place: clean(x.place),
      diets: [...new Set((x.diets ?? []).map((d) => d.toLowerCase().trim()).filter(Boolean))].slice(0, 10),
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
