// Leads (docs/feature-leads.md). Pure rules: reading an event page's facts, checking a lead against a
// business, and drafting the offer email. No network or storage here (see lead-run.mts), so it is all tested.
//
// A lead is an upcoming event that will need food for a group, found on its public page: nobody has asked
// yet. Proof finds the organiser's public email and drafts an offer; the owner approves it and sends it from
// their own email. The wording is a template filled from the page and the menu: no LLM writes it.
import { createHash } from "node:crypto";
import { DEFAULT_HEADCOUNT, suggestOrder } from "./draft.mts";
import type { Business, CateringRequest, Lead, LeadEmail, LeadKind, LeadMatch } from "./model.mts";
import { findPlace, milesBetween } from "./places.mts";
import { nyDate, nyTime } from "./seed.mts";

const HOUR = 3_600_000;
const TZ = "America/New_York";
const KINDS: LeadKind[] = ["hackathon", "conference", "race", "sports", "school", "office", "community", "other"];

/** Stable id from the URL, so the same page is saved once. */
export const leadIdFor = (url: string) => `lead-${createHash("sha256").update(url.trim().toLowerCase().replace(/\/+$/, "")).digest("hex").slice(0, 16)}`;

// ---- Reading a page ----

/** What String's extractor fills in from an event page. Descriptions are its instructions. */
export const LEAD_SCHEMA = {
  type: "object",
  properties: {
    isUpcomingEvent: {
      type: "boolean",
      description:
        "True only if this page is about one specific event or opening that hasn't finished yet, where a group of people will gather and eat: a hackathon, conference, race, tournament, school staff day, office opening, community event. False for lists of many events, news about past events, businesses selling things, job posts and venues.",
    },
    name: { type: ["string", "null"], description: "The event's name, e.g. 'eeg/hack'." },
    kind: { type: "string", enum: KINDS, description: "What sort of event it is." },
    startDate: { type: ["string", "null"], description: "First day, YYYY-MM-DD." },
    startTime: { type: ["string", "null"], description: "Start time on the first day, HH:MM (24h), if stated." },
    endDate: { type: ["string", "null"], description: "Last day, YYYY-MM-DD; the start date for a one-day event." },
    place: { type: ["string", "null"], description: "Venue address or town, e.g. '837 Washington St, New York, NY'." },
    headcount: { type: ["integer", "null"], description: "How many people are expected, e.g. 150 for 'Join 150 student builders'." },
    meals: {
      type: "array",
      description: "Meals or food breaks in the schedule, e.g. breakfast on Sunday at 9:00.",
      items: {
        type: "object",
        properties: {
          label: { type: "string", description: "Breakfast, Lunch, Dinner, Brunch, Snacks or Coffee." },
          date: { type: ["string", "null"], description: "YYYY-MM-DD" },
          time: { type: ["string", "null"], description: "HH:MM (24h)" },
        },
        required: ["label"],
      },
    },
    organizer: { type: ["string", "null"], description: "Who runs it, e.g. 'NYU Entrepreneurship & Entertainment Group'." },
    contactEmail: { type: ["string", "null"], description: "A public contact email exactly as shown on the page. Null if none is shown; never guess one." },
    summary: { type: ["string", "null"], description: "One sentence: what it is, when, where, how many people." },
    likelihood: { type: "number", description: "0 to 1: how likely the organisers are to buy food from a local business for it." },
  },
  required: ["isUpcomingEvent", "meals", "likelihood"],
} as const;

export type ExtractedLead = {
  isUpcomingEvent: boolean;
  name?: string | null;
  kind?: string | null;
  startDate?: string | null;
  startTime?: string | null;
  endDate?: string | null;
  place?: string | null;
  headcount?: number | null;
  meals: { label: string; date?: string | null; time?: string | null }[];
  organizer?: string | null;
  contactEmail?: string | null;
  summary?: string | null;
  likelihood: number;
};

const isDate = (s?: string | null): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
const isTime = (s?: string | null): s is string => Boolean(s && /^\d{2}:\d{2}$/.test(s));
const clean = (s?: string | null, max = 160) => {
  const t = s?.replace(/\s+/g, " ").trim();
  return t && /[a-z0-9]/i.test(t) && !/^(null|none|n\/a|unknown)$/i.test(t) ? t.slice(0, max) : undefined;
};
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
/** When each meal usually happens, if the page gives a day but no time. */
const MEAL_TIME: Record<string, string> = { breakfast: "08:00", brunch: "10:30", lunch: "12:00", dinner: "18:00" };
const mealName = (label: string) => label.trim().replace(/^\w/, (c) => c.toUpperCase());

/**
 * Code checks the extractor's answer and builds the lead. `pageText`, when we could read the page ourselves,
 * must contain the email: an address that isn't on the page is dropped, never guessed.
 * Null when it isn't an upcoming event, or it has finished.
 */
export function buildLead(url: string, x: ExtractedLead, now = new Date(), foundBy: Lead["foundBy"] = "search", pageText?: string): Lead | null {
  if (!x.isUpcomingEvent) return null;
  const today = nyDate(now);
  const start = isDate(x.startDate) ? x.startDate : undefined;
  const end = isDate(x.endDate) && (!start || x.endDate >= start) ? x.endDate : start;
  if (end && end < today) return null;
  // A search result with no date can't be told apart from an old page; a pasted link is the owner's call.
  if (!start && foundBy === "search") return null;

  const meals = (x.meals ?? [])
    .map((m): Lead["meals"][number] | null => {
      const label = clean(m.label, 40);
      if (!label) return null;
      const date = isDate(m.date) ? m.date : undefined;
      const time = isTime(m.time) ? m.time : MEAL_TIME[label.toLowerCase()] ?? "12:00";
      return date ? { label: mealName(label), at: nyTime(date, time) } : { label: mealName(label) };
    })
    .filter((m): m is Lead["meals"][number] => m !== null && (!m.at || Date.parse(m.at) > now.getTime()));

  const email = clean(x.contactEmail, 120)?.toLowerCase();
  const emailOk = email && EMAIL.test(email) && !/\.(png|jpe?g|gif|svg|webp)$/.test(email) && (!pageText || pageText.toLowerCase().includes(email));
  const headcount = Number.isInteger(x.headcount) && x.headcount! >= 5 && x.headcount! <= 20_000 ? x.headcount! : undefined;
  const name = clean(x.name, 100) ?? new URL(url).hostname;
  const kind = KINDS.includes(x.kind as LeadKind) ? (x.kind as LeadKind) : "other";

  return {
    id: leadIdFor(url),
    kind,
    name,
    url,
    foundAt: now.toISOString(),
    foundBy,
    startsAt: start ? nyTime(start, isTime(x.startTime) ? x.startTime : "09:00") : undefined,
    endsAt: end ? nyTime(end, "23:00") : undefined,
    place: clean(x.place, 120),
    headcount,
    meals,
    organizer: clean(x.organizer, 100),
    contactEmail: emailOk ? email : undefined,
    summary: clean(x.summary, 300) ?? name,
    score: Math.round(Math.min(1, Math.max(0, (Number(x.likelihood) || 0.3) + (emailOk ? 0.1 : 0) + (meals.length ? 0.1 : 0))) * 100) / 100,
    status: "found",
    matches: [],
  };
}

// ---- Reading a page without String (no key, or String failed) ----

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthOf = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const to24 = (h: number, m: string, ampm: string) => `${String((h % 12) + (/p/i.test(ampm) ? 12 : 0)).padStart(2, "0")}:${m}`;

const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', apos: "'", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', middot: "·", ndash: "–", mdash: "—", lt: "<", gt: ">" };
/** "Hustle 5k &amp; Fun Run" → "Hustle 5k & Fun Run". */
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m));

/** Visible text of an HTML page. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A plain reading of an event page with patterns: title, a "December 11-13, 2026" date range, "150 student
 * builders", the first public email, and schedule lines like "Sun, Dec 13 … 9:00am Breakfast".
 * Rougher than String's extractor, so the score is lower; good enough for a pasted link.
 */
export function readEventPage(html: string): ExtractedLead {
  const text = htmlToText(html);
  const meta = (name: string) => {
    const v = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']+)`, "i"))?.[1];
    return v && decodeEntities(v);
  };
  const rawTitle = meta("og:title") ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  const title = rawTitle && decodeEntities(rawTitle);

  const range = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:\s*[-–]\s*(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?(\d{1,2}))?,?\s+(20\d\d)\b/i);
  let startDate: string | undefined, endDate: string | undefined, year: number | undefined;
  if (range) {
    year = Number(range[5]);
    startDate = ymd(year, monthOf(range[1]), Number(range[2]));
    endDate = range[4] ? ymd(year, monthOf(range[3] ?? range[1]), Number(range[4])) : startDate;
  }

  // Schedule: remember the last "Sun, Dec 13" seen, then pin each "9:00am Breakfast" to it.
  const meals: ExtractedLead["meals"] = [];
  const token = /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b|\b(\d{1,2}):(\d{2})\s*(am|pm)\s+(Breakfast|Brunch|Lunch|Dinner)\b/gi;
  let day: string | undefined;
  for (const m of text.matchAll(token)) {
    if (m[1]) day = year ? ymd(year, monthOf(m[1]), Number(m[2])) : undefined;
    else if (day && !meals.some((x) => x.label.toLowerCase() === m[6].toLowerCase() && x.date === day))
      meals.push({ label: mealName(m[6].toLowerCase()), date: day, time: to24(Number(m[3]), m[4], m[5]) });
  }

  const head = text.match(/\b(\d{2,5})\+?\s+(?:[a-z]+\s+)?(people|attendees|guests|participants|students|builders|hackers|developers|runners|players|members|employees|teachers|volunteers)\b/i);
  const emails = [...html.matchAll(/(?:mailto:)?([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g)].map((m) => m[1].toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|svg|webp)$/.test(e) && !/example\.|sentry|wixpress|@2x/.test(e));
  const description = meta("og:description") ?? meta("description");
  const kind: LeadKind = /hackathon|hack\b|builders/i.test(text) ? "hackathon" : /\b5k|10k|half marathon|fun run|race\b/i.test(text) ? "race" : /tournament|league|showcase/i.test(text) ? "sports" : /conference|summit|symposium/i.test(text) ? "conference" : "other";

  return {
    isUpcomingEvent: Boolean(startDate),
    name: title?.trim(),
    kind,
    startDate,
    endDate,
    place: text.match(/\b\d{1,5}\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)*\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Pl|Place|Way|Dr|Drive)\.?,\s*[A-Z][\w ]+,\s*(?:NY|New York|NJ|CT)\b/)?.[0],
    headcount: head ? Number(head[1]) : null,
    meals,
    organizer: null,
    contactEmail: emails[0] ?? null,
    summary: description?.trim(),
    likelihood: 0.4,
  };
}

// ---- Checking a lead against a business ----

/** Events this big are offered up to BIG_EVENT_MILES away, outside the delivery radius, with a warning. */
export const BIG_EVENT = 100;
export const BIG_EVENT_MILES = 25;
const BREAKFAST_FOODS =["breakfast", "bagels", "bakery", "doughnuts", "pastries", "coffee"];
const isMorning = (label: string) => /breakfast|brunch|coffee/i.test(label);
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }).replace(":00", "").replace(" ", "").toLowerCase();

export type LeadCheck =
  | { ok: true; match: LeadMatch; meal?: Lead["meals"][number]; miles?: number; shortNotice: boolean }
  | { ok: false; why: string };

/**
 * Can this business feed this lead? A lead String found must pass the hard checks (not over, inside the
 * delivery radius, food the business makes). A link the owner pasted is their call, so those become warnings.
 */
export function checkLead(lead: Lead, business: Business, now = new Date()): LeadCheck {
  const strict = lead.foundBy === "search";
  const reasons: string[] = [];
  const warnings: string[] = [];
  const fail = (why: string): LeadCheck => ({ ok: false, why });

  const ends = lead.endsAt ?? lead.startsAt;
  if (ends && Date.parse(ends) < now.getTime()) return fail("it's over");
  if (!lead.startsAt) warnings.push("No date on the page: check it before you send");

  // Food: a business that doesn't make breakfast isn't offered a breakfast-only event.
  const morningShop = business.cuisines.some((c) => BREAKFAST_FOODS.includes(c.toLowerCase()));
  const upcoming = lead.meals.filter((m) => !m.at || Date.parse(m.at) > now.getTime());
  const fits = upcoming.filter((m) => !isMorning(m.label) || morningShop);
  if (upcoming.length && !fits.length) {
    if (strict) return fail(`they only list ${upcoming.map((m) => m.label.toLowerCase()).join(" and ")}`);
    warnings.push(`They list ${upcoming.map((m) => m.label.toLowerCase()).join(" and ")}, which you don't make`);
  }
  if (!upcoming.length) warnings.push("The page doesn't list meals: the email asks what they need");

  // The meal to offer: the first one with enough notice, else the first one at all (short notice).
  const enough = (m: Lead["meals"][number]) => !m.at || (Date.parse(m.at) - now.getTime()) / HOUR >= business.minNoticeHours;
  const meal = fits.find(enough) ?? fits[0];
  // No meal on the page: judge the notice from when the event starts.
  const shortNotice = meal ? Boolean(meal.at && !enough(meal)) : Boolean(lead.startsAt && Date.parse(lead.startsAt) > now.getTime() && !enough({ label: "", at: lead.startsAt }));
  if (meal) reasons.push(`${meal.label}${meal.at ? ` ${shortDay(meal.at)}, ${timeOf(meal.at)}` : ""}`);
  const noticeAt = meal?.at ?? lead.startsAt;
  if (shortNotice && noticeAt) {
    const hours = Math.max(1, Math.round((Date.parse(noticeAt) - now.getTime()) / HOUR));
    warnings.push(`${meal?.label ?? "It starts"} ${meal ? "is " : ""}in ${hours} h; you usually need ${business.minNoticeHours} h. The email also offers their next event`);
  }
  if (meal?.at && business.blockedDates.includes(nyDate(new Date(meal.at)))) {
    if (strict) return fail(`${nyDate(new Date(meal.at))} is blocked`);
    warnings.push("That day is blocked in Setup");
  }

  // Distance.
  const place = findPlace(lead.place) ?? findPlace(`${lead.name} ${lead.summary}`);
  let miles: number | undefined;
  if (place) {
    miles = Math.round(milesBetween(business.location, place.at) * 10) / 10;
    if (miles > business.deliveryRadiusMiles) {
      // A big event's order can pay for a longer trip, so String's finds for 100+ people reach further.
      const reach = (lead.headcount ?? 0) >= BIG_EVENT ? BIG_EVENT_MILES : business.deliveryRadiusMiles;
      if (strict && miles > reach) return fail(`${miles} mi away`);
      warnings.push(`${miles} mi away, outside your ${business.deliveryRadiusMiles} mi delivery radius: offer pickup or a delivery fee`);
    } else reasons.push(`${miles} mi away`);
  } else warnings.push("Couldn't tell where it is from the page");

  if (lead.headcount) reasons.push(`about ${lead.headcount} people`);
  else warnings.push(`No headcount on the page: the quote assumes ${DEFAULT_HEADCOUNT}`);
  if (lead.contactEmail) reasons.push(`public email: ${lead.contactEmail}`);
  else warnings.push("No email on the page: contact them through their page");

  const score = Math.round(lead.score * (shortNotice ? 0.7 : 1) * (lead.contactEmail ? 1 : 0.7) * (warnings.length > 3 ? 0.8 : 1) * 100) / 100;
  return { ok: true, match: { businessId: business.id, score, reasons, ...(warnings.length && { warnings }) }, meal, miles, shortNotice };
}

// ---- The email ----

const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const itemName = (name: string) => name.replace(/\s*\(.*?\)\s*/g, " ").trim().replace(/^\w/, (c) => c.toLowerCase());

/** The offer email from the business to the organiser. Items and total come from the menu, not the wording. */
export function draftLeadEmail(lead: Lead, business: Business, check: Extract<LeadCheck, { ok: true }>, orderUrl: string, now = new Date()): LeadEmail {
  const { meal, miles, shortNotice } = check;
  const mealWord = (meal?.label ?? "food").toLowerCase();
  // suggestOrder works on a request; give it the meal as one.
  const asRequest: CateringRequest = {
    id: lead.id, source: "direct", url: lead.url, postedAt: lead.foundAt, foundAt: lead.foundAt, text: `${mealWord} ${lead.summary}`,
    wants: { food: mealWord, headcount: lead.headcount, eventAt: meal?.at ?? lead.startsAt, diets: [] },
    score: lead.score, status: "found", matches: [],
  };
  const items = suggestOrder(asRequest, business, now);
  const menu = new Map(business.menu.map((m) => [m.id, m]));
  const totalCents = items.reduce((s, i) => s + (menu.get(i.menuItemId)?.priceCents ?? 0) * i.quantity, 0);
  const people = lead.headcount ?? DEFAULT_HEADCOUNT;
  const list = items.map((i) => `${i.quantity} × ${itemName(menu.get(i.menuItemId)?.name ?? i.menuItemId)}`).join(" and ");
  const when = meal?.at ? `${shortDay(meal.at)} at ${timeOf(meal.at)}` : lead.startsAt ? shortDay(lead.startsAt) : undefined;
  const far = miles !== undefined && miles > business.deliveryRadiusMiles;
  const started = Boolean(lead.startsAt && Date.parse(lead.startsAt) < now.getTime());

  const lines = [
    `Hi${lead.organizer ? ` ${lead.organizer} team` : ""},`,
    "",
    `I run ${business.name} in ${business.location.label}. I saw ${lead.name} ${started && lead.endsAt ? `runs until ${shortDay(lead.endsAt)}` : `is coming up${lead.startsAt ? ` on ${shortDay(lead.startsAt)}` : ""}`}${lead.place ? ` at ${lead.place}` : ""}${lead.headcount ? ` with about ${lead.headcount} people` : ""}, and wanted to offer to cater ${meal ? `the ${mealWord}` : "food for it"}.`,
    "",
    items.length ? `For ${people} people${when ? ` on ${when}` : ""}, we'd suggest ${list}: ${dollars(totalCents)} in total. Happy to change it to fit what you need.` : "Tell me what you need and I'll send a quote.",
    shortNotice ? `I know that's soon. If ${meal ? mealWord : "food"} isn't covered yet, reply and I'll confirm today what we can make in time.` : `We need ${business.minNoticeHours} hours' notice.`,
    far ? `We're in ${business.location.label}, so it would be pickup or delivery for a fee.` : `${miles !== undefined ? "We're nearby and can deliver" : "We can deliver nearby"}, or you can pick up.`,
    "",
    `If this one is already covered, we'd love to feed your next event.`,
    `Menu and ordering: ${orderUrl}`,
    "",
    "Thanks,",
    business.name,
  ];
  return {
    ...(lead.contactEmail && { to: lead.contactEmail }),
    subject: `${meal ? mealName(mealWord) : "Catering"} for ${lead.name} from ${business.name}`,
    body: lines.join("\n"),
    items,
    totalCents,
    status: "drafted",
  };
}

/** Every business that can feed this lead, best first, each with its drafted email. Keeps decisions already made. */
export function matchLead(lead: Lead, businesses: Business[], orderUrlFor: (businessId: string) => string, now = new Date()): LeadMatch[] {
  const out: LeadMatch[] = [];
  for (const business of businesses) {
    // A pasted link is for the business that pasted it only.
    const existing = lead.matches.find((m) => m.businessId === business.id);
    if (lead.foundBy === "link" && !existing) continue;
    const check = checkLead(lead, business, now);
    if (!check.ok) continue;
    // Once the owner has acted on the email, it stays as it is.
    const email = existing?.email && existing.email.status !== "drafted" ? existing.email : draftLeadEmail(lead, business, check, orderUrlFor(business.id), now);
    out.push({ ...check.match, email });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** A lead whose event is over and whose email was never sent. */
export const leadExpired = (lead: Lead, now = new Date()) => {
  const ends = lead.endsAt ?? lead.startsAt;
  return Boolean(ends && Date.parse(ends) < now.getTime());
};
