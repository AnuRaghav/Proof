// Leads (docs/feature-leads.md). Pure rules: reading an event page's facts, checking a lead against a
// business, and drafting the offer email. No network or storage here (see lead-run.mts), so it is all tested.
//
// A lead is an upcoming event that will need food for a group, found on its public page: nobody has asked
// yet. Proof finds the organiser's public email and drafts an offer; the owner approves it and sends it from
// their own email. The wording is a template filled from the page and the menu: no LLM writes it.
import { createHash } from "node:crypto";
import { DEFAULT_HEADCOUNT, suggestOrder } from "./draft.mts";
import type { Business, CateringRequest, Lead, LeadEmail, LeadKind, LeadMatch } from "./model.mts";
import { offerLine } from "./offers.mts";
import { findPlace, milesBetween } from "./places.mts";
import { nyDate, nyTime } from "./seed.mts";

const HOUR = 3_600_000;
const TZ = "America/New_York";
const KINDS: LeadKind[] = ["hackathon", "conference", "race", "sports", "school", "office", "community", "other"];

/** Stable id from the URL, so the same page is saved once. */
/**
 * One spelling per page, so the same page found twice is opened once: no #fragment, no tracking parameters
 * (Eventbrite's lists add ?aff=…, Google adds utm_…), no trailing slash, lower case.
 */
export function sameUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|aff$|ref$|refid$|fbclid$|gclid$|_gl$|mc_|_ga$|ebdssbdestsearch)/i.test(k)) u.searchParams.delete(k);
    return u.toString().toLowerCase().replace(/\?$/, "").replace(/\/+$/, "");
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}
export const leadIdFor = (url: string) => `lead-${createHash("sha256").update(sameUrl(url)).digest("hex").slice(0, 16)}`;

/** The same event under another link (its organiser's site and Eventbrite, say): same name and first day. */
export function sameEvent(a: Pick<Lead, "name" | "startsAt">, b: Pick<Lead, "name" | "startsAt">): boolean {
  const key = (l: Pick<Lead, "name" | "startsAt">) => `${l.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}|${l.startsAt?.slice(0, 10) ?? ""}`;
  return Boolean(a.startsAt && b.startsAt) && key(a) === key(b);
}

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
    place: { type: ["string", "null"], description: "Venue with its town or full address, e.g. 'New York Athletic Club, Pelham Manor, NY' or '837 Washington St, New York, NY'." },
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

/** "2027-05-31" or "2027-05-31T10:00:00-04:00" (String's extractor returns both) → the date, and the time if given. */
const splitDate = (s?: string | null): { date?: string; time?: string } => {
  const m = s?.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return m ? { date: m[1], time: m[2] } : {};
};
const isTime = (s?: string | null): s is string => Boolean(s && /^\d{2}:\d{2}$/.test(s));
const clean = (s?: string | null, max = 160) => {
  const t = s?.replace(/\s+/g, " ").trim();
  return t && /[a-z0-9]/i.test(t) && !/^(null|none|n\/a|unknown)$/i.test(t) ? t.slice(0, max) : undefined;
};
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
/** A meal or food break, by its label. */
const MEAL_WORD = /\b(breakfast|brunch|lunch|dinner|supper|snacks?|coffee|refreshments|reception|food|meal|bagels?|pizza)\b/i;

/**
 * The venue with its town, so it can be placed. The extractor sometimes gives only the venue ("New York
 * Athletic Club - Travers Island"); the town is usually printed right after it on the page.
 */
export function placeWithTown(place: string | undefined, pageText?: string): string | undefined {
  if (!place || findPlace(place) || !pageText) return place;
  const at = pageText.indexOf(place);
  const near = at >= 0 ? pageText.slice(at + place.length, at + place.length + 120) : "";
  const town = findPlace(near);
  return town ? `${place}, ${town.name}` : place;
}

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
  const s0 = splitDate(x.startDate);
  const e0 = splitDate(x.endDate);
  const start = s0.date;
  const end = e0.date && (!start || e0.date >= start) ? e0.date : start;
  const startTime = isTime(x.startTime) ? x.startTime : s0.time;
  if (end && end < today) return null;
  // A search result with no date can't be told apart from an old page; a pasted link is the owner's call.
  if (!start && foundBy === "search") return null;

  const meals = (x.meals ?? [])
    .map((m): Lead["meals"][number] | null => {
      const label = clean(m.label, 40);
      // The extractor sometimes puts the date line in as a "meal" ("Thursday, January 21 • 8 AM"): not a meal.
      if (!label || !MEAL_WORD.test(label)) return null;
      const { date, time: inDate } = splitDate(m.date);
      // No time given: a breakfast on the first day starts with the event; otherwise the meal's usual time.
      const word = label.match(MEAL_WORD)![1].toLowerCase();
      const morning = word === "breakfast" || word === "coffee" || word.startsWith("bagel");
      const time = isTime(m.time) ? m.time : (inDate ?? (morning && date === start ? startTime : undefined) ?? MEAL_TIME[morning ? "breakfast" : word] ?? "12:00");
      return date ? { label: mealName(label), at: nyTime(date, time) } : { label: mealName(label) };
    })
    .filter((m): m is Lead["meals"][number] => m !== null && (!m.at || Date.parse(m.at) > now.getTime()));

  // No meal times on the page, but "Business Breakfast" in the name: that's the meal, on the first day.
  if (!meals.length) {
    const named = `${x.name ?? ""} ${x.summary ?? ""}`.match(/\b(breakfast|brunch|lunch|dinner)\b/i)?.[1].toLowerCase();
    if (named) meals.push(start ? { label: mealName(named), at: nyTime(start, startTime ?? MEAL_TIME[named]) } : { label: mealName(named) });
  }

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
    startsAt: start ? nyTime(start, startTime ?? "09:00") : undefined,
    endsAt: end ? nyTime(end, "23:00") : undefined,
    place: placeWithTown(clean(x.place, 120), pageText),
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

// ---- Social posts, read from Google's listing only ----

/** Social sites. Their pages are never opened (most sit behind a login, and Meta forbids automated collection). */
export const SOCIAL_SITES = {
  facebook: { name: "Facebook", host: /(^|\.)(facebook\.com|fb\.com|fb\.me)$/i, post: /\/events\/|\/posts\/|\/permalink|\/groups\/[^/]+\/(posts|permalink)/i },
  instagram: { name: "Instagram", host: /(^|\.)instagram\.com$/i, post: /\/(p|reel)\//i },
  linkedin: { name: "LinkedIn", host: /(^|\.)linkedin\.com$/i, post: /\/events\/|\/posts\/|\/feed\/update\//i },
  x: { name: "X", host: /(^|\.)(x\.com|twitter\.com)$/i, post: /\/status\//i },
  threads: { name: "Threads", host: /(^|\.)threads\.(net|com)$/i, post: /\/post\//i },
  tiktok: { name: "TikTok", host: /(^|\.)tiktok\.com$/i, post: /\/video\//i },
  nextdoor: { name: "Nextdoor", host: /(^|\.)nextdoor\.com$/i, post: /\/(p|events?)\//i },
} as const;
export type SocialSite = keyof typeof SOCIAL_SITES;

/** Which social site a link is on, if any. */
export function socialSite(url: string): SocialSite | undefined {
  try {
    const host = new URL(url).hostname;
    return (Object.keys(SOCIAL_SITES) as SocialSite[]).find((k) => SOCIAL_SITES[k].host.test(host));
  } catch {
    return undefined;
  }
}
/** A post or event on a social site (not a profile, a search or a login page). */
export const isSocialPost = (url: string) => {
  const site = socialSite(url);
  return Boolean(site && SOCIAL_SITES[site].post.test(new URL(url).pathname));
};

/** A title Google cut short, finished with the words of the link's last wordy part. */
export function finishTitle(title: string, url: string): string {
  if (!/(\.\.\.|…)\s*$/.test(title)) return title;
  const head = title.replace(/\s*(\.\.\.|…)\s*$/, "").trim();
  let slug = "";
  try {
    slug = new URL(url).pathname.split("/").filter((p) => /[a-z]-[a-z]/i.test(p)).pop() ?? "";
  } catch {}
  const words = slug.split("-").filter(Boolean);
  const have = head.split(/\s+/).length;
  const rest = words.slice(have).map((w) => w.replace(/^\w/, (c) => c.toUpperCase()));
  return rest.length && words.length > have ? `${head} ${rest.join(" ")}` : head;
}

/** A Google result: the link, its title and the snippet Google shows. */
export type Listing = { url: string; title: string; snippet: string };

/** The text of a Google listing, for reading and for checking an email is printed in it. */
export const listingText = (l: Listing) => `${l.title}. ${l.snippet}`.replace(/\s+/g, " ").trim();

/**
 * Reads a social post or event from its Google listing alone: "Westchester Children's Association 20th Annual
 * Advocacy Breakfast | Public · Hosted by Westchester Children's Association ; Tuesday, October 20, 2026 at
 * 8:00AM EDT ; Harrison Meadows Country Club". The post itself is never opened.
 */
export function readListing(l: Listing): ExtractedLead {
  const site = socialSite(l.url);
  const text = listingText(l);
  const esc = (t: string) => t.replace(/[<&]/g, " ");
  const x = readEventPage(`<title>${esc(l.title)}</title><body>${esc(text)}</body>`);

  // "Ana on Instagram: "Pancake breakfast this Sunday…"" → the caption is what it's about.
  const said = l.title.match(/^(.+?) on (?:Instagram|Facebook|X|Threads|TikTok|LinkedIn)\s*:\s*["“]?(.+?)["”]?$/i);
  const name = (said?.[2] ?? l.title)
    .replace(/\s*[|·–-]\s*(Facebook|Instagram|LinkedIn|X|Threads|TikTok|Nextdoor)\s*$/i, "")
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s+in [A-Z][\w .'-]+?, [A-Z]{2} on [A-Z][a-z]{2} \d{1,2}, 20\d\d$/, "")
    .slice(0, 100)
    .trim();
  const time = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/i);
  // Google cuts long titles ("…Annual Advocacy ..."): finish it from the link ("…-advocacy-breakfast/").
  const full = finishTitle(name, l.url);
  // Facebook: "Event in White Plains, NY by TCF USA Westchester, NY Chapter on Saturday …" (not "by Eventbrite").
  const by = text.match(/\bevent in [^.]*?\bby (.+?) on (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\b/i)?.[1];
  const organizer =
    text.match(/\bHosted by ([^;·|]+?)(?:\s+and \d+ others?)?\s*(?:[;·|]|$)/i)?.[1] ??
    (by && !/^eventbrite$/i.test(by.trim()) ? by : undefined) ??
    said?.[1] ??
    l.title.match(/\(@([\w.]+)\)/)?.[1] ??
    undefined;
  // The place: the snippet part that names a town or a street, not the host's.
  const parts = l.snippet.split(/\s+[;·|]\s+|\s*;\s*/).map((p) => p.trim()).filter(Boolean);
  // Facebook titles: "Westchester Annual Gala in White Plains, NY on Jan 23, 2027".
  const titled = l.title.match(/\bin ([A-Z][\w .'-]+?, [A-Z]{2})(?: on |\s*$)/)?.[1];
  // Facebook snippets: "Networking event in North White Plains, NY by …".
  const said2 = text.match(/\bevent in ([A-Z][\w .'-]+?, [A-Z]{2})\b/)?.[1];
  const place = x.place ?? titled ?? said2 ?? parts.find((p) => !/hosted by|public|going|interested/i.test(p) && (findPlace(p) || /\b(st|street|ave|avenue|rd|road|club|center|centre|hall|park|church|school|library)\b/i.test(p)));

  // Social posts skip String's "is this an event that will eat?" check, so leave out the obvious ones that won't.
  const noFood = /\b(warehouse sale|yard sale|garage sale|clearance|black friday|cyber monday|sale!|online|virtual|webinar|livestream|zoom)\b/i.test(text);
  return {
    ...x,
    isUpcomingEvent: Boolean(x.startDate) && !noFood,
    name: full || x.name,
    startTime: time ? to24(Number(time[1]), time[2] ?? "00", time[3] + "m") : null,
    place: place?.slice(0, 120) ?? null,
    organizer: organizer?.trim() ?? null,
    summary: l.snippet.slice(0, 300),
    // A post asking for or announcing food is a better lead than a bare event.
    likelihood: /breakfast|brunch|lunch|dinner|cater|food|pancake|bagel/i.test(text) ? 0.55 : 0.35,
    ...(site && { kind: x.kind }),
  };
}

// ---- Checking a lead against a business ----

/** Events this big are offered up to BIG_EVENT_MILES away, outside the delivery radius, with a warning. */
export const BIG_EVENT = 100;
export const BIG_EVENT_MILES = 25;
/** How far away a found event may be when the owner hasn't chosen (Leads screen). */
export const LEAD_RADIUS = 15;
export const leadRadius = (b: Pick<Business, "leadRadiusMiles">) => b.leadRadiusMiles ?? LEAD_RADIUS;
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
      // Shown up to the owner's lead distance with a warning; a big event's order can pay for a longer trip.
      const reach = Math.max(leadRadius(business), (lead.headcount ?? 0) >= BIG_EVENT ? BIG_EVENT_MILES : 0);
      if (strict && miles > reach) return fail(`${miles} mi away`);
      warnings.push(`${miles} mi away, outside your ${business.deliveryRadiusMiles} mi delivery radius: offer pickup or a delivery fee`);
    } else reasons.push(`${miles} mi away`);
  } else {
    // A find String can't place may be anywhere (Syracuse, Sydney): only a pasted link is the owner's call.
    if (strict) return fail("couldn't tell where it is");
    warnings.push("Couldn't tell where it is from the page");
  }

  if (lead.headcount) reasons.push(`about ${lead.headcount} people`);
  else warnings.push(`No headcount on the page: the quote assumes ${DEFAULT_HEADCOUNT}`);
  if (lead.contactEmail) reasons.push(`public email: ${lead.contactEmail}`);
  if (lead.contactPhone) reasons.push(`phone: ${lead.contactPhone}`);
  if (!lead.contactEmail && !lead.contactPhone) warnings.push("No email or phone found: contact them through their page");
  else if (!lead.contactEmail) warnings.push("No email found: call them, and use the email as your notes");

  const score = Math.round(lead.score * (shortNotice ? 0.7 : 1) * (lead.contactEmail ? 1 : lead.contactPhone ? 0.85 : 0.7) * (warnings.length > 3 ? 0.8 : 1) * 100) / 100;
  return { ok: true, match: { businessId: business.id, score, reasons, ...(warnings.length && { warnings }) }, meal, miles, shortNotice };
}

// ---- The email ----

/** The email's menu link, swapped for the invoice: the organiser orders and pays there. */
export const withPayLink = (body: string, payUrl: string, invoiced = true) => {
  const line = `Order and pay online${invoiced ? " (Whop has emailed you this invoice too)" : ""}: ${payUrl}`;
  const old = /^(Menu and ordering|Order and pay online)\b.*$/m;
  return old.test(body) ? body.replace(old, line) : `${body}\n\n${line}`;
};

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
    // The business's first-order code for lead emails, so an order it wins shows it came from here.
    ...(offerLine(business, "leads") ? [offerLine(business, "leads")] : []),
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

// ---- Listing pages (one page, many events) ----
// A listing page (Eventbrite's /d/ pages, "?page=2", Luma's city pages) isn't one event: reading it as a lead
// picks an event at random. Instead the run opens it and reads each single-event page it links to.

const LISTING_URL = [
  /eventbrite\.[a-z.]+\/d\//i,
  /eventbrite\.[a-z.]+\/b\//i,
  /[?&]page=\d+/i,
  /(lu\.ma|luma\.com)\/(discover|explore|nyc|new-york|sf|la|boston|calendar)(\/|$|\?)/i,
  /runsignup\.com\/Races(\/|\?|$)/i,
  /meetup\.com\/find\//i,
  /devpost\.com\/hackathons/i,
  /allevents\.in\//i,
];
/** Sign-up forms and log-ins: not an event's page, nothing to read. */
const FORM_URL = [/runsignup\.com\/Race\/Register/i, /\/(register|checkout|signin|sign-in|login|log-in)(\/|\?|$)/i];
/** Pages that are about one event. */
const EVENT_URL = [
  /^https?:\/\/(www\.)?eventbrite\.[a-z.]+\/e\/[\w-]+/i,
  /^https?:\/\/(lu\.ma|luma\.com)\/(?!(discover|explore|signin|login|create|pricing|home|calendar|user|u|nyc|new-york|sf|la|boston|about|terms|privacy|ios|android)(\/|$|\?))[\w.-]{5,60}\/?$/i,
  /^https?:\/\/(www\.)?runsignup\.com\/Race\/[A-Z]{2}\/[\w-]+\/[\w-]+\/?$/i,
  /^https?:\/\/(www\.)?meetup\.com\/[\w-]+\/events\/\d+/i,
  /^https?:\/\/[\w-]+\.devpost\.com\/?$/i,
];

export const isListingUrl = (url: string) => LISTING_URL.some((re) => re.test(url));
/** Ticketing and event sites: their own pages show the platform's support line, not the organiser's. */
export const onPlatform = (url: string) => /(^|\.)(eventbrite\.[a-z.]+|lu\.ma|luma\.com|runsignup\.com|meetup\.com|devpost\.com)$/i.test(new URL(url).hostname.replace(/^www\./, ""));
/** One event's own page on a ticketing site (query string ignored). */
export const isEventUrl = (url: string) => EVENT_URL.some((re) => re.test(url.replace(/[?#].*$/, "")));
/** Worth reading as one event: an event page on a ticketing site, or any page elsewhere that isn't a listing or a form. */
export const isEventPage = (url: string) => !isFormUrl(url) && !isListingUrl(url) && (!onPlatform(url) || isEventUrl(url));
export const isFormUrl = (url: string) => FORM_URL.some((re) => re.test(url));

/** Every link on a page, made absolute, without #fragments, each once. */
export function linksIn(html: string, base: string): { url: string; text: string }[] {
  const out = new Map<string, string>();
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const u = new URL(decodeEntities(m[1]), base);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      const url = u.toString();
      if (!out.has(url)) out.set(url, htmlToText(m[2]).slice(0, 80));
    } catch {}
  }
  return [...out].map(([url, text]) => ({ url, text }));
}

/** The single-event pages a listing page links to (query strings dropped), at most `max`. */
export function eventLinksIn(html: string, base: string, max = 20): string[] {
  const seen = new Set<string>();
  for (const { url } of linksIn(html, base)) {
    const clean = url.replace(/\?.*$/, "");
    if (EVENT_URL.some((re) => re.test(clean)) && !isListingUrl(clean) && !isFormUrl(clean)) seen.add(clean);
    if (seen.size >= max) break;
  }
  return [...seen];
}

// ---- Contact details ----
// A lead String found is kept only with an email or phone number that is printed on a page about the event
// or its organiser (see lead-run.mts, findContact). Nothing is guessed or made up from a name.

const JUNK_EMAIL = /(^|[.@])(example|sentry|wixpress|sentry-next|domain|email|yourdomain|yoursite|test)\.|^(no-?reply|do-?not-?reply|noreply|mailer-daemon|postmaster|abuse|privacy|legal|dmca|unsubscribe|bounce)[@+]|^(you|your|name|user|someone|first\.last|firstname|john\.?doe|jane\.?doe)@|\.(png|jpe?g|gif|svg|webp|css|js)$|@\dx\b/i;
/** Ticketing and platform addresses: not the organiser. */
const PLATFORM_EMAIL = /@(?:[\w-]+\.)*(eventbrite|evbuc|luma|lu\.ma|runsignup|meetup|devpost|google|facebook|instagram|apple|microsoft|cloudflare|squarespace|wix|godaddy|mapquest|yelp|tripadvisor|foursquare|yellowpages|bbb|groupon|ticketmaster|seatgeek|stubhub|allevents|patch|nextdoor|linkedin|tiktok|twitter|x)\./i;

/** Emails shown on a page (mailto links and text), junk and platform addresses dropped. */
export function emailsIn(html: string): string[] {
  const found = new Set<string>();
  const add = (e: string) => {
    const email = decodeURIComponent(e).toLowerCase().replace(/^mailto:/, "").replace(/[.,;:]+$/, "");
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}$/.test(email) && !JUNK_EMAIL.test(email) && !PLATFORM_EMAIL.test(email)) found.add(email);
  };
  for (const m of html.matchAll(/mailto:([^"'?\s>]+)/gi)) add(m[1]);
  for (const m of htmlToText(html).matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)) add(m[0]);
  return [...found];
}

/** A US number that can exist: area code and exchange don't start with 0 or 1, and not a 555-01xx film number. */
export function validPhone(raw: string): string | undefined {
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  if (d.length !== 10 || !/^[2-9]\d\d[2-9]\d{6}$/.test(d)) return undefined;
  if (/^\d{3}555(01\d\d)$/.test(d) || /(\d)\1{6}/.test(d)) return undefined;
  // Toll-free numbers are companies' support lines (the ticketing site's, a sponsor's), not a local organiser.
  if (/^8(00|33|44|55|66|77|88)/.test(d)) return undefined;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Phone numbers shown on a page (tel: links, and written like "(914) 555-1234" or "914-555-1234"). */
export function phonesIn(html: string): string[] {
  const found = new Set<string>();
  for (const m of html.matchAll(/tel:([+\d\s().-]{10,20})/gi)) { const p = validPhone(m[1]); if (p) found.add(p); }
  for (const m of htmlToText(html).matchAll(/(?<![\d-])(?:\+?1[\s.-]?)?\(?([2-9]\d\d)\)?[\s.-]?([2-9]\d\d)[\s.-](\d{4})(?![\d-])/g)) {
    const p = validPhone(`${m[1]}${m[2]}${m[3]}`);
    if (p) found.add(p);
  }
  return [...found];
}

/** Ticketing, social and asset hosts: never the organiser's own website. */
const NOT_A_WEBSITE = /(^|\.)(lu\.ma|goo\.gl|youtu\.be|bit\.ly|linktr\.ee|fb\.com|x\.com|t\.co)$|eventbrite|evbuc|evbstatic|luma|runsignup|meetup|devpost|google|gstatic|facebook|instagram|twitter|tiktok|youtube|linkedin|apple\.com|spotify|cloudflare|zoom\.us|mapbox|openstreetmap|w3\.org|schema\.org|wikipedia|stripe|paypal|venmo|amazonaws|cloudfront|jsdelivr|unpkg|typekit|fonts\./i;

/** Where an event page says who runs it: organiser profiles on the ticketing site, then outside websites. */
export function organizerLinksIn(html: string, base: string): { profiles: string[]; websites: string[] } {
  const profiles = new Set<string>();
  const websites = new Set<string>();
  const baseHost = new URL(base).hostname.replace(/^www\./, "");
  for (const { url } of linksIn(html, base)) {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (/eventbrite\.[a-z.]+$/.test(host) && /^\/o\/[\w-]+/.test(u.pathname)) profiles.add(`${u.origin}${u.pathname}`);
    else if (/^(lu\.ma|luma\.com)$/.test(host) && /^\/(user|u)\/[\w-]+/.test(u.pathname)) profiles.add(`${u.origin}${u.pathname}`);
    else if (/meetup\.com$/.test(host) && /^\/[\w-]+\/?$/.test(u.pathname) && !/^\/(find|topics|cities|apps|about|help|lp)\b/.test(u.pathname)) profiles.add(`${u.origin}${u.pathname}`);
    else if (host !== baseHost && !NOT_A_WEBSITE.test(host) && !/\.(png|jpe?g|gif|svg|webp|css|js|ico|pdf|webmanifest)$/i.test(u.pathname)) websites.add(`${u.origin}/`);
  }
  return { profiles: [...profiles].slice(0, 2), websites: [...websites].slice(0, 3) };
}

/** Same-site links to a contact or about page. */
export function contactLinksIn(html: string, base: string): string[] {
  const host = new URL(base).hostname;
  return linksIn(html, base)
    .filter(({ url, text }) => new URL(url).hostname === host && /contact|about|connect|reach|get-in-touch/i.test(`${new URL(url).pathname} ${text}`))
    .map(({ url }) => url)
    .slice(0, 2);
}

/** Does this page talk about this event or its organiser? Contact details only count from such a page. */
export function mentions(text: string, lead: Pick<Lead, "name" | "organizer" | "url">, pageUrl: string): boolean {
  if (new URL(pageUrl).hostname.replace(/^www\./, "") === new URL(lead.url).hostname.replace(/^www\./, "") && !/eventbrite|luma|lu\.ma|meetup|runsignup|devpost/i.test(new URL(lead.url).hostname)) return true;
  const t = text.toLowerCase();
  const named = (s?: string) => Boolean(s && s.trim().length >= 4 && t.includes(s.trim().toLowerCase()));
  return named(lead.name) || named(lead.organizer);
}

/** The email most likely to reach the organiser: on their own domain, then a general inbox, then the first. */
export function bestEmail(emails: string[], site?: string): string | undefined {
  const host = site ? new URL(site).hostname.replace(/^www\./, "") : "";
  const score = (e: string) => (host && e.endsWith(`@${host}`) ? 2 : 0) + (/^(info|hello|contact|events?|team|office|admin|catering|race|director)@/.test(e) ? 1 : 0);
  return [...emails].sort((a, b) => score(b) - score(a))[0];
}
