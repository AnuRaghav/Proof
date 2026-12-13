// Advertising that a business caters (docs/feature-advertising.md). Zach owns this file.
// Plans up to 2 posts a week for the business's own accounts, from what people nearby asked for,
// the season and what the shop posted lately. Wording is a template; items and prices come from the menu.
// Nothing is posted here: the owner approves every ad and posts it (Copy and open).
import { createHash } from "node:crypto";
import { foodsOf, foodsWanted, itemsNamed, makesReason } from "./match.mts";
import type { Ad, AdPlatform, Business, CateringRequest, MenuItem } from "./model.mts";
import { offerLine } from "./offers.mts";
import { findPlace, milesBetween } from "./places.mts";

const DAY = 86_400_000;
const TZ = "America/New_York";
/** Most ad themes a week, each drafted once per platform. */
export const ADS_PER_WEEK = 2;
/** Platforms an ad is drafted for when the business hasn't listed its accounts. */
export const DEFAULT_PLATFORMS: AdPlatform[] = ["instagram", "facebook"];

/** A post the shop already made, read through String. */
export type OwnPost = { platform: AdPlatform; text: string; postedAt?: string };

// ---- Dates ----

const nyDate = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Monday of the week, YYYY-MM-DD in New York. */
export function weekOf(at: Date): string {
  const today = nyDate(at);
  const day = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 Sunday
  return addDays(today, -((day + 6) % 7));
}

// ---- Seasons ----

type Season = { name: string; hook: string; from: string; to: string; groups?: string[] };

/** Busy catering times in the year, MM-DD. Ads mention one when it starts within 3 weeks. */
const SEASONS: Season[] = [
  { name: "office holiday parties", hook: "Holiday party at the office?", from: "12-01", to: "12-23" },
  { name: "New Year's Day brunch", hook: "Hosting New Year's Day brunch?", from: "12-26", to: "01-01", groups: ["breakfast", "bagels"] },
  { name: "Super Bowl parties", hook: "Super Bowl party coming up?", from: "02-01", to: "02-12" },
  { name: "Mother's Day brunch", hook: "Mother's Day brunch for the family?", from: "05-01", to: "05-12", groups: ["breakfast", "bagels", "pastries", "cakes"] },
  { name: "graduation parties", hook: "Graduation party this month?", from: "05-15", to: "06-30" },
  { name: "Fourth of July", hook: "Feeding a crowd on the Fourth?", from: "06-20", to: "07-04" },
  { name: "back-to-school breakfasts", hook: "Back-to-school breakfast for the teachers?", from: "08-25", to: "09-12", groups: ["breakfast", "bagels", "pastries", "doughnuts"] },
  { name: "Thanksgiving week", hook: "Hosting for Thanksgiving week?", from: "11-15", to: "11-27" },
];

/** The season running now or starting within 3 weeks, if any. */
export function seasonNear(at: Date): Season | undefined {
  const today = nyDate(at);
  const year = Number(today.slice(0, 4));
  for (const s of SEASONS) {
    for (const y of [year - 1, year, year + 1]) {
      const from = `${y}-${s.from}`;
      const to = s.to < s.from ? `${y + 1}-${s.to}` : `${y}-${s.to}`;
      if (today <= to && addDays(today, 21) >= from) return { ...s, from, to };
    }
  }
  return undefined;
}

// ---- Demand ----

/** Requests from the last 30 days that this business could have served: matched to it, or near it. */
export function nearbyDemand(business: Business, requests: CateringRequest[], now: Date): CateringRequest[] {
  const since = now.getTime() - 30 * DAY;
  return requests.filter((r) => {
    if (Date.parse(r.foundAt) < since || r.fromPage) return false;
    if (r.matches.some((m) => m.businessId === business.id)) return true;
    const place = findPlace(r.wants.place) ?? findPlace(r.text);
    return Boolean(place && milesBetween(place.at, business.location) <= Math.max(business.deliveryRadiusMiles, 10));
  });
}

type Theme = { group: string; count: number };

/** The foods the business makes, most asked-for nearby first. */
export function themes(business: Business, demand: CateringRequest[]): Theme[] {
  const makes = foodsOf(business);
  const counts = new Map<string, number>();
  for (const r of demand) for (const g of foodsWanted(r)) if (makes.has(g)) counts.set(g, (counts.get(g) ?? 0) + 1);
  // What it makes but nobody asked for yet comes after, in the order of its own cuisines.
  const own = [...makes].filter((g) => !counts.has(g) && pickItems(business, g).length > 0);
  return [...[...counts].sort((a, b) => b[1] - a[1]).map(([group, count]) => ({ group, count })), ...own.map((group) => ({ group, count: 0 }))];
}

// ---- Wording ----

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const itemName = (m: MenuItem) => m.name.replace(/\s*\(.*?\)\s*/g, " ").trim();
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const notice = (hours: number) => (hours >= 48 && hours % 24 === 0 ? `${hours / 24} days` : hours >= 24 && hours % 24 === 0 ? "a day" : `${hours} hours`);
const tag = (s: string) => `#${s.toLowerCase().replace(/[^a-z0-9]/g, "")}`;

/** One or two menu items to offer: the best value for a group, and the one that feeds the most. */
export function pickItems(business: Business, group: string, exclude = new Set<string>()): MenuItem[] {
  // Items named for the food; for a meal or food the shop lists as its own ("breakfast"), anything but drinks.
  const named = itemsNamed(business, [group]);
  const pool = business.cuisines.includes(group) ? business.menu : named;
  const options = pool.filter((m) => !exclude.has(m.id) && (!/coffee|espresso/i.test(m.name) || group === "coffee"));
  if (!options.length) return [];
  const perHead = [...options].sort((a, b) => a.priceCents / a.serves - b.priceCents / b.serves)[0];
  const biggest = [...options].sort((a, b) => b.serves - a.serves)[0];
  return biggest.id === perHead.id ? [perHead] : [perHead, biggest];
}

const HOOKS: Record<string, string> = {
  breakfast: "Office breakfast coming up?",
  bagels: "Feeding a crowd this week?",
  coffee: "Morning meeting coming up?",
  sushi: "Planning a party?",
  cakes: "Celebrating something?",
  desserts: "Celebrating something?",
};

/** The post for one platform. Instagram captions can't hold a working link, so it points to the bio. */
export function adText(business: Business, items: MenuItem[], platform: AdPlatform, hook: string, orderUrl: string, group: string): string {
  // "bagel platter for 12 ($65)": the name already says how many it serves, or we add it.
  const offer = items.map((m) => `${lower(itemName(m))}${/\bfor \d+\b/i.test(itemName(m)) ? "" : ` for ${m.serves}`} (${dollars(m.priceCents)})`).join(", ");
  const fulfil = business.deliveryRadiusMiles > 0 ? `pickup, or delivery within ${business.deliveryRadiusMiles} mi` : "pickup";
  const min = business.minOrderCents > 0 ? `, ${dollars(business.minOrderCents)} minimum` : "";
  const code = offerLine(business, "posts");
  const body = `${hook} ${business.name} in ${business.location.label} caters: ${offer}. Order ${notice(business.minNoticeHours)} ahead for ${fulfil}${min}.${code ? ` ${code}` : ""}`;
  if (platform === "instagram") return `${body} Order through the link in our bio.\n\n${[tag("catering"), tag(business.location.label), tag(`${business.location.label}catering`), tag(group)].join(" ")}`;
  return `${body} Order here: ${orderUrl}`;
}

// ---- Planning ----

/** A stable id, so planning the same week twice doesn't make duplicates. */
const adId = (businessId: string, week: string, group: string, platform: AdPlatform) =>
  `ad-${createHash("sha256").update(`${businessId}|${week}|${group}|${platform}`).digest("hex").slice(0, 14)}`;

/** The business's order page for an ad. */
export const orderUrlFor = (site: string, businessId: string, id?: string) => `${site}/#/b/${encodeURIComponent(businessId)}${id ? `?ad=${id}` : ""}`;

/**
 * This week's ads for one business: up to ADS_PER_WEEK themes, each drafted for every platform the
 * business uses. Skips a week that already has ads, and themes it advertised in the last 3 weeks or
 * that its own recent posts already cover.
 */
export function planAds(p: { business: Business; requests: CateringRequest[]; ownPosts: OwnPost[]; pastAds: Ad[]; now: Date; site: string }): Ad[] {
  const { business, now } = p;
  const week = weekOf(now);
  const mine = p.pastAds.filter((a) => a.businessId === business.id);
  if (mine.some((a) => a.weekOf === week)) return [];

  const recentWeeks = new Set([1, 2, 3].map((n) => addDays(week, -7 * n)));
  const usedLately = new Set(mine.filter((a) => recentWeeks.has(a.weekOf)).flatMap((a) => a.why.filter((w) => w.startsWith("theme: ")).map((w) => w.slice(7))));
  const postedText = p.ownPosts.filter((o) => !o.postedAt || Date.parse(o.postedAt) > now.getTime() - 21 * DAY).map((o) => o.text.toLowerCase()).join("\n");

  const demand = nearbyDemand(business, p.requests, now);
  const season = seasonNear(now);
  const blocked = new Set(business.blockedDates);
  const platforms = (Object.keys(business.socials ?? {}) as AdPlatform[]).filter((k) => business.socials?.[k]);
  const targets = platforms.length ? platforms : DEFAULT_PLATFORMS;

  const ads: Ad[] = [];
  for (const theme of themes(business, demand)) {
    if (ads.length / targets.length >= ADS_PER_WEEK) break;
    if (usedLately.has(theme.group)) continue;
    // Each ad offers something the week's other ad doesn't.
    const items = pickItems(business, theme.group, new Set(ads.flatMap((a) => a.items.map((i) => i.menuItemId))));
    if (!items.length) continue;
    // The shop just posted about this: say something else.
    if (items.some((m) => postedText.includes(itemName(m).toLowerCase()))) continue;

    const useSeason = season && (!season.groups || season.groups.includes(theme.group)) && !blocked.has(season.to) && ads.length === 0;
    const hook = useSeason ? season.hook : HOOKS[theme.group] ?? "Feeding a group?";
    const why = [
      theme.count > 0 ? `${theme.count} ${theme.count === 1 ? "request" : "requests"} for ${theme.group} near you in the last 30 days` : `${makesReason([theme.group]).replace(/^makes /, "you make ")}; no requests for it nearby yet`,
      ...(useSeason ? [`${season.name} ${season.from <= nyDate(now) ? "now" : "coming up"}`] : []),
      ...(p.ownPosts.length ? ["not in your recent posts"] : []),
      `theme: ${theme.group}`,
    ];
    for (const platform of targets) {
      const id = adId(business.id, week, theme.group, platform);
      const orderUrl = orderUrlFor(p.site, business.id, id);
      ads.push({
        id,
        businessId: business.id,
        platform,
        weekOf: week,
        text: adText(business, items, platform, hook, orderUrl, theme.group),
        items: items.map((m) => ({ menuItemId: m.id, quantity: 1 })),
        why,
        orderUrl,
        status: "drafted",
        createdAt: now.toISOString(),
        ...(business.sandbox && { sandbox: true }),
      });
    }
  }
  return ads;
}

/** The reasons to show the owner (the "theme:" entry is bookkeeping). */
export const shownWhy = (ad: Pick<Ad, "why">) => ad.why.filter((w) => !w.startsWith("theme: "));
