// Leads (docs/feature-leads.md). Searching for event pages with String, reading them, finding and checking
// each event's contact details, saving leads and matching them to businesses. The rules are in leads.mts.
import { getStore } from "@netlify/blobs";
import { promises as dns } from "node:dns";
import {
  bestEmail, buildLead, sameEvent, sameUrl, contactLinksIn, emailsIn, eventLinksIn, htmlToText, isEventPage, isFormUrl, isListingUrl, leadExpired, leadIdFor,
  LEAD_SCHEMA, matchLead, mentions, onPlatform, organizerLinksIn, phonesIn, readEventPage, type ExtractedLead,
} from "./leads.mts";
import type { Lead, LeadRun } from "./model.mts";
import { isSocialPost, listingText, readListing, socialSite, SOCIAL_SITES, type Listing } from "./leads.mts";
import { openLiveBrowser, type LiveBrowser } from "./string-browser.mts";
import { orderUrlFor } from "./promote.mts";
import { nyTime, nyDate } from "./seed.mts";
import { getItem, listItems, putItem } from "./store.mts";
import { blockedReason, isSandbox, resolveLink, stringCall } from "./string.mts";

/** Most event pages read per run, to bound cost and time (background functions get 15 min). */
const MAX_READ = 30;
/** Listing pages opened per run. */
const MAX_LISTINGS = 4;
/** String agents (browser tabs) working at once. String's Free plan runs 3 browsers at a time. */
const AGENTS = 3;
/** Pages read at once when no browser could be opened. */
const AT_ONCE = 4;
/** Pages the contact search may open for one event, and web searches it may run. */
const CONTACT_PAGES = 6;
const CONTACT_SEARCHES = 3;

// ---- Where to look (tune here) ----
// Event pages for the next month near our businesses: NYC and Westchester (Sunshine Bagels is in Ardsley).
// Results that are listing pages are opened and each event on them is read.
const EVENT_SITES = "(site:lu.ma OR site:luma.com OR site:eventbrite.com OR site:runsignup.com OR site:devpost.com OR site:meetup.com)";
export const LEAD_QUERIES = [
  `${EVENT_SITES} hackathon New York`,
  `${EVENT_SITES} Westchester breakfast`,
  `${EVENT_SITES} 5K Westchester`,
  `${EVENT_SITES} tournament Westchester`,
  "hackathon NYC breakfast provided",
  "Westchester 5K race post-race breakfast",
  "Westchester youth tournament Ardsley",
  "Westchester County networking breakfast",
  "new office opening White Plains ribbon cutting",
  // Community calendars: ordinary pages, opened and read like event pages.
  "site:patch.com/new-york calendar Westchester breakfast",
];

// Social posts and events: read only from Google's listing (title and snippet). The posts themselves are never
// opened: most sit behind a login, and Meta's terms forbid automated collection. Social results from the past
// month are mostly about events that already happened, so these ask for the next two months' dates instead.
const TOWNS = `("White Plains, NY" OR "Tarrytown, NY" OR "Scarsdale, NY" OR "Dobbs Ferry, NY" OR "Ardsley, NY" OR "Hartsdale, NY" OR "Elmsford, NY" OR "Irvington, NY" OR "Yonkers, NY")`;
export function socialQueries(now = new Date()): string[] {
  const months = [0, 1].map((ahead) => {
    const d = new Date(now.getFullYear(), now.getMonth() + ahead, 1);
    return { short: d.toLocaleString("en-US", { month: "short" }), long: d.toLocaleString("en-US", { month: "long" }), year: d.getFullYear() };
  });
  return [
    ...months.flatMap((m) => [
      `site:facebook.com/events ${TOWNS} "${m.short}" ${m.year}`,
      `site:facebook.com/events Westchester "NY on ${m.short}" ${m.year}`,
      `site:facebook.com/events Westchester (breakfast OR brunch OR luncheon) "${m.long}" ${m.year}`,
      `site:instagram.com Westchester (breakfast OR brunch OR luncheon OR "food provided") "${m.long}" ${m.year}`,
    ]),
    `site:linkedin.com/events Westchester (breakfast OR networking)`,
    `(site:x.com OR site:threads.net) Westchester (breakfast OR catering) "${months[0].long}"`,
    `site:nextdoor.com Westchester (catering OR breakfast) event`,
  ];
}

const runs = () => getStore({ name: "runs", consistency: "strong" });

async function saveRun(run: LeadRun) {
  try {
    await runs().setJSON("leads", run);
  } catch (e) {
    console.error("leads: couldn't save the run:", (e as Error).message);
  }
}

export const lastLeadRun = async () => ((await runs().get("leads", { type: "json" })) as LeadRun | null) ?? undefined;

/** Steps kept in the live log. */
const MAX_STEPS = 120;
export type Log = (text: string, url?: string, agent?: number) => void;

/** Adds steps to a running search's log and saves it at most every 1.5 s, so the Leads screen can follow along. */
function stepLog(run: LeadRun) {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> = Promise.resolve();
  const flush = () => {
    timer = undefined;
    last = Date.now();
    saving = saveRun({ ...run, running: true });
  };
  const log: Log = (text, url, agent) => {
    run.steps = [...(run.steps ?? []), { at: new Date().toISOString(), text, ...(url && { url }), ...(agent && { agent }) }].slice(-MAX_STEPS);
    timer ??= setTimeout(flush, Math.max(0, 1_500 - (Date.now() - last)));
  };
  /** Stops saving and waits for a save in flight, so it can't land after the run's final save. */
  const stop = async () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    await saving;
  };
  return { log, stop };
}

// ---- Opening pages ----

export type Page = { url: string; html: string; text: string };

/**
 * A page's HTML. Through String when there's a key (it renders JavaScript, which Eventbrite and Luma need),
 * else fetched directly. Null for block pages, login walls and errors.
 */
export async function getPage(url: string): Promise<Page | null> {
  if (!isSandbox()) {
    try {
      const res = await stringCall<{ statusCode: number; data?: string; finalUrl?: string }>("/fetch", { url }, 60_000);
      const html = res?.data ?? "";
      if (!blockedReason(res?.statusCode ?? 0, html)) return { url: res.finalUrl ?? url, html, text: htmlToText(html) };
    } catch (e) {
      console.warn(`leads: String couldn't open ${url}:`, (e as Error).message);
    }
  }
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ProofLeads/1.0)" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    const html = res.ok ? await res.text() : "";
    return res.ok && !blockedReason(200, html) ? { url: res.url || url, html, text: htmlToText(html) } : null;
  } catch {
    return null;
  }
}

/** True when the email's domain accepts mail (has MX records, or at least an address). */
export async function emailDomainWorks(email: string): Promise<boolean> {
  const domain = email.split("@")[1];
  const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 5_000))]);
  try {
    if ((await within(dns.resolveMx(domain))).length) return true;
  } catch {}
  try {
    return (await within(dns.resolve4(domain))).length > 0;
  } catch {
    return false;
  }
}

/** Web results through String (URLs only), for the contact search. */
async function searchUrls(query: string, max = 3): Promise<string[]> {
  if (isSandbox()) return [];
  const r = await stringCall<any>("/search", { query, country: "us", language: "en" });
  const rows: { url?: string }[] = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.results) ? r.results : [];
  const urls = await Promise.all(rows.filter((x) => x.url).slice(0, max).map((x) => resolveLink(x.url!)));
  return urls.filter((u) => !u.startsWith("https://request.usestring.ai/"));
}

// ---- Finding and checking contact details ----

export type Contact = { email?: string; phone?: string; source: NonNullable<Lead["contactSource"]> };
export type ContactDeps = { getPage: typeof getPage; searchUrls: typeof searchUrls; emailDomainWorks: typeof emailDomainWorks; now: Date; log?: Log };

/**
 * getPage through String's watched browser tab, so the owner sees each page as it's read. Falls back to
 * getPage (String's fetch) when the tab can't open a page or gets a block page.
 */
function browserPages(browser: LiveBrowser): typeof getPage {
  return async (url) => {
    const page = await browser.open(url);
    if (page && !blockedReason(200, page.html)) return { url: page.url, html: page.html, text: htmlToText(page.html) };
    return getPage(url);
  };
}

/**
 * The organiser's email or phone number, looked for in order: the event page, the organiser's profile on the
 * ticketing site, the organiser's own website and its contact page, then a web search for the organiser.
 * A detail counts only if it is printed on a page that is the event's own site or names the event or its
 * organiser, and an email only if its domain accepts mail. Null when nothing passes.
 */
export async function findContact(lead: Lead, eventPage: Page | null, deps: ContactDeps = { getPage, searchUrls, emailDomainWorks, now: new Date() }): Promise<Contact | null> {
  let opened = 0;
  const seen = new Set<string>();
  const open = async (url: string) => {
    // Social pages are never opened (a login wall, and Meta forbids automated collection).
    if (seen.has(url) || opened >= CONTACT_PAGES || isFormUrl(url) || socialSite(url)) return null;
    seen.add(url);
    opened++;
    deps.log?.("Looking for a contact", url);
    return deps.getPage(url).catch(() => null);
  };
  const check = async (page: Page | null, how: Contact["source"]["how"]): Promise<Contact | null> => {
    if (!page || !mentions(page.text, lead, page.url)) return null;
    const emails: string[] = [];
    for (const e of emailsIn(page.html)) if (await deps.emailDomainWorks(e)) emails.push(e);
    const email = bestEmail(emails, how === "organiser's website" ? page.url : undefined);
    // A ticketing site's page shows the site's own support line, never the organiser's.
    const phone = onPlatform(page.url) ? undefined : phonesIn(page.html)[0];
    return email || phone ? { ...(email && { email }), ...(phone && { phone }), source: { url: page.url, how, checkedAt: deps.now.toISOString() } } : null;
  };

  if (eventPage) seen.add(eventPage.url);
  const onEvent = await check(eventPage, "event page");
  if (onEvent?.email) return onEvent;

  const { profiles, websites } = eventPage ? organizerLinksIn(eventPage.html, eventPage.url) : { profiles: [], websites: [] };
  const sites = new Set(websites);
  for (const url of profiles) {
    const page = await open(url);
    const found = await check(page, "organiser's page");
    if (found?.email) return found;
    if (page) organizerLinksIn(page.html, page.url).websites.forEach((w) => sites.add(w));
  }
  for (const url of [...sites].slice(0, 2)) {
    const home = await open(url);
    const found = await check(home, "organiser's website");
    if (found?.email) return found;
    for (const c of home ? contactLinksIn(home.html, home.url) : []) {
      const more = await check(await open(c), "organiser's website");
      if (more?.email) return more;
      if (more && !onEvent) return more;
    }
    if (found && !onEvent) return found;
  }
  if (onEvent) return onEvent;

  // Last: ask the web who the organiser is and how to reach them.
  // The organiser by name; the event by its exact name; then its name and town, loosely (Google rarely has an
  // exact match for a long title).
  const town = lead.place?.split(",").slice(-2).join(",").trim();
  const queries = [
    lead.organizer && `"${lead.organizer}" contact`,
    `"${lead.name}" contact email`,
    `${lead.name}${town ? ` ${town}` : ""} contact`,
  ].filter(Boolean).slice(0, CONTACT_SEARCHES) as string[];
  for (const q of queries) {
    deps.log?.(`Searching the web: ${q}`);
    const urls = await deps.searchUrls(q).catch(() => [] as string[]);
    for (const url of urls) {
      const found = await check(await open(url), "web search");
      if (found) return found;
    }
  }
  return null;
}

// ---- Reading one event page ----

/**
 * Read an event page into a lead, with checked contact details. String's extractor reads it when there's a
 * key; otherwise, or if String fails, a plain reading with patterns (readEventPage). Null if it isn't an
 * upcoming event. The lead's email and phone are only ever what findContact checked.
 */
export async function readLead(url: string, foundBy: Lead["foundBy"], now = new Date(), deps?: ContactDeps): Promise<Lead | null> {
  deps?.log?.("Reading the event page", url);
  const page = await (deps?.getPage ?? getPage)(url);
  let x: ExtractedLead | null = null;
  if (!isSandbox()) {
    try {
      const res = await stringCall<any>("/fetch", { url, jsonSchema: LEAD_SCHEMA }, 60_000);
      if (res?.extracted !== false && typeof res?.isUpcomingEvent === "boolean") x = res as ExtractedLead;
      else console.warn(`leads: String couldn't read ${url} (${res?.reason ?? "no schema output"})`);
    } catch (e) {
      console.warn(`leads: String failed on ${url}:`, (e as Error).message);
    }
  }
  if (!x && page) x = readEventPage(page.html);
  if (!x) throw new Error("Couldn't open that page");
  const lead = buildLead(url, x, now, foundBy, page?.text);
  if (!lead) return null;
  const contact = await findContact(lead, page, deps ?? { getPage, searchUrls, emailDomainWorks, now });
  const { contactEmail: _unchecked, ...rest } = lead;
  return { ...rest, ...(contact?.email && { contactEmail: contact.email }), ...(contact?.phone && { contactPhone: contact.phone }), ...(contact && { contactSource: contact.source }) };
}

// ---- Searching ----

/** Google results through String for the event and social queries, past month, with titles and snippets. Deduped. */
async function searchLeadPages(now: Date): Promise<Listing[]> {
  // Event pages: posted in the past month. Social posts: any time, since the queries name upcoming dates.
  const asks = [...LEAD_QUERIES.map((query) => ({ query, dateRange: "month" })), ...socialQueries(now).map((query) => ({ query }))];
  const results = await Promise.allSettled(asks.map((a) => stringCall("/search", { ...a, country: "us", language: "en" })));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  type Row = { url?: string; title?: string; snippet?: string; description?: string };
  const rows = (r: any): Row[] => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.results) ? r.results : []);
  const found = await Promise.all(
    results.flatMap((r) => (r.status === "fulfilled" ? rows(r.value) : [])).filter((r) => r.url)
      .map(async (r): Promise<Listing> => ({ url: await resolveLink(r.url!), title: r.title ?? "", snippet: r.snippet ?? r.description ?? "" })),
  );
  const seen = new Set<string>();
  return found.filter((l) => !l.url.startsWith("https://request.usestring.ai/") && !seen.has(sameUrl(l.url)) && seen.add(sameUrl(l.url)));
}

/**
 * A social post or event, from its Google listing only, with a checked contact: an email printed in the
 * listing (if its domain takes mail), else the organiser's own website or a web search. Null if it isn't an
 * upcoming event. The post itself is never opened.
 */
export async function readSocial(l: Listing, now: Date, deps: ContactDeps): Promise<Lead | null> {
  const text = listingText(l);
  const lead = buildLead(l.url, readListing(l), now, "search", text);
  if (!lead) return null;
  const listed = lead.contactEmail && (await deps.emailDomainWorks(lead.contactEmail)) ? lead.contactEmail : undefined;
  const contact = listed
    ? { email: listed, source: { url: l.url, how: "web search" as const, checkedAt: now.toISOString() } }
    : await findContact(lead, null, deps);
  const { contactEmail: _unchecked, ...rest } = lead;
  return { ...rest, ...(contact?.email && { contactEmail: contact.email }), ...(contact?.phone && { contactPhone: contact.phone }), ...(contact && { contactSource: contact.source }) };
}

/**
 * One lead search, by several String agents at once: find pages → open listing pages and take each event on
 * them → skip known → each agent takes the next event, reads it and looks for its contact → keep events with
 * a checked email or phone → match. No page is opened twice in a run, and no event is saved twice.
 * Sandbox (no key): matches the seed's leads only.
 */
export async function runLeadSearch(site: string, now = new Date()): Promise<LeadRun> {
  const run: LeadRun = { at: now.toISOString(), candidates: 0, skipped: 0, rejected: 0, saved: 0, listings: 0, noContact: 0, repeats: 0, sandbox: isSandbox(), steps: [] };
  const { log, stop } = stepLog(run);
  let browsers: LiveBrowser[] = [];
  await saveRun({ ...run, running: true });
  try {
    if (!isSandbox()) {
      // Each agent is a String Browser tab the owner can watch. If none open, String's fetch reads the pages.
      const opened = await Promise.allSettled(Array.from({ length: AGENTS }, () => openLiveBrowser()));
      browsers = opened.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      const failed = opened.find((r): r is PromiseRejectedResult => r.status === "rejected");
      run.agents = browsers.map((b, i) => ({ n: i + 1, watchUrl: b.watchUrl, watchUntil: b.watchUntil }));
      if (browsers.length) log(`${browsers.length} String ${browsers.length === 1 ? "agent is" : "agents are"} ready: watch each one read its pages`);
      if (failed) log(`${browsers.length ? "Fewer agents" : "No live view"} this time (${(failed.reason as Error).message}).`);

      // Every page opened this run, by its one spelling: a second agent asking for it gets the first answer.
      const pages = new Map<string, Promise<Page | null>>();
      const agents = (browsers.length ? browsers : Array.from({ length: AT_ONCE }, () => undefined)).map((browser, i) => {
        const n = browser ? i + 1 : undefined;
        const say: Log = (text, url) => log(text, url, n);
        const read = browser ? browserPages(browser) : getPage;
        const getOnce: typeof getPage = (url) => {
          const key = sameUrl(url);
          const known = pages.get(key);
          if (known) {
            run.repeats!++;
            say("Already opened this page, so not again", url);
            return known;
          }
          const page = read(url);
          pages.set(key, page);
          return page;
        };
        return { n, say, deps: { getPage: getOnce, searchUrls, emailDomainWorks, now, log: say } satisfies ContactDeps };
      });

      log(`Searching Google for event pages and social posts (${LEAD_QUERIES.length + socialQueries(now).length} searches)`);
      const results = await searchLeadPages(now);
      run.candidates = results.length;
      const direct: string[] = [];
      const listings: string[] = [];
      const social = new Map<string, Listing>();
      for (const r of results) {
        const url = r.url;
        if (socialSite(url)) {
          // A recurring event is listed once per date: read it once.
          const name = readListing(r).name?.toLowerCase();
          const again = name && [...social.values()].some((o) => readListing(o).name?.toLowerCase() === name);
          if (isSocialPost(url) && !again) social.set(url, r);
          else run.skipped++; // a profile, a search or a login page, or another date of one already listed
        } else if (isListingUrl(url)) listings.push(url);
        else if (isEventPage(url)) direct.push(url);
        else run.skipped++; // a form, or a ticketing site's page that isn't an event (donate, sponsor, a project)
      }
      run.social = social.size;
      log(`${results.length} results: ${listings.length} event lists, ${direct.length} event pages and ${social.size} social posts`);

      // A listing page isn't one event: the agents open the lists, one each, and take each event they link to.
      const listed: string[] = [];
      await together(listings.slice(0, MAX_LISTINGS), agents, async (url, a) => {
        a.say("Opening an event list", url);
        const page = await a.deps.getPage(url);
        if (!page) { run.rejected++; return; }
        run.listings!++;
        const links = eventLinksIn(page.html, page.url);
        a.say(`${links.length} events on that list`, url);
        listed.push(...links);
      });
      run.skipped += Math.max(0, listings.length - MAX_LISTINGS);

      // Take turns between search results and events from listing pages, so both get read within the cap.
      const events = new Map<string, string>();
      const posts = [...social.keys()];
      for (let i = 0; i < Math.max(direct.length, listed.length, posts.length); i++) {
        for (const url of [direct[i], listed[i], posts[i]]) if (url && !events.has(sameUrl(url))) events.set(sameUrl(url), url);
      }
      const known = await listItems("leads");
      const toRead: string[] = [];
      for (const url of events.values()) {
        const id = leadIdFor(url);
        if (known.some((l) => l.id === id) || (await runs().get(`rejected/${id}`)) !== null || toRead.length >= MAX_READ) run.skipped++;
        else toRead.push(url);
      }
      log(`${toRead.length} new events for ${agents.length} ${agents.length === 1 ? "agent" : "agents"} (${run.skipped} already seen or over today's limit)`);

      // Each agent takes the next event as soon as it's free.
      await together(toRead, agents, async (url, a) => {
        const id = leadIdFor(url);
        let lead: Lead | null;
        const post = social.get(url);
        try {
          if (post) a.say(`Reading Google's listing of a ${SOCIAL_SITES[socialSite(url)!].name} post (the post itself isn't opened)`, url);
          lead = post ? await readSocial(post, now, a.deps) : await readLead(url, "search", now, a.deps);
        } catch (e) {
          // Couldn't open it: not a verdict on the page, so it's tried again next run.
          console.error(`leads: couldn't read ${url}:`, (e as Error).message);
          a.say("Couldn't open that page; it's tried again next time", url);
          run.rejected++;
          return;
        }
        if (!lead || (!lead.contactEmail && !lead.contactPhone)) {
          if (lead) run.noContact!++;
          else run.rejected++;
          a.say(lead ? `Dropped ${lead.name}: no email or phone found` : "Not an upcoming event", url);
          await runs().setJSON(`rejected/${id}`, { url, at: now.toISOString(), why: lead ? "no contact" : "not an upcoming event" });
          return;
        }
        const twin = known.find((l) => sameEvent(l, lead!));
        if (twin) {
          run.skipped++;
          a.say(`Same event as a lead already saved (${twin.name}), so not saved again`, url);
          await runs().setJSON(`rejected/${id}`, { url, at: now.toISOString(), why: `same event as ${twin.id}` });
          return;
        }
        known.push(lead);
        await putItem("leads", lead);
        run.saved++;
        a.say(`Saved: ${lead.name} (${lead.contactEmail ?? lead.contactPhone})`, lead.url);
      });
    }
    await matchLeads(site, now);
  } catch (e) {
    run.error = (e as Error).message;
    console.error("leads: search failed:", run.error);
    log(`Search failed: ${run.error}`);
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
  log(run.error ? "Stopped" : `Done: ${run.saved} new ${run.saved === 1 ? "lead" : "leads"} saved`);
  await stop();
  // The browsers have closed, so their live views are gone; the log stays.
  const { agents: _gone, ...done } = run;
  await saveRun(done);
  return done;
}

/** Each worker takes the next item as soon as it's free, until none are left. */
async function together<T, W>(items: T[], workers: W[], fn: (item: T, worker: W) => Promise<void>) {
  const queue = [...items];
  await Promise.all(workers.map(async (w) => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item, w);
  }));
}

// ---- Matching ----

/** Matches every open lead to every business (keeping decisions already made) and expires finished ones. */
export async function matchLeads(site: string, now = new Date()) {
  const [leads, businesses] = await Promise.all([listItems("leads"), listItems("businesses")]);
  for (const lead of leads) {
    if (lead.status === "skipped" || lead.status === "expired") continue;
    if (leadExpired(lead, now) && !lead.matches.some((m) => m.email?.status === "sent")) {
      await putItem("leads", { ...lead, status: "expired" });
      continue;
    }
    // Real leads go to every business; demo leads only to demo businesses.
    const eligible = businesses.filter((b) => !lead.sandbox || b.sandbox);
    const matches = matchLead(lead, eligible, (id) => orderUrlFor(site, id), now);
    await putItem("leads", { ...lead, matches, status: matches.length ? "matched" : "found" });
  }
}

/**
 * The owner pasted an event link. Read it, save it, and draft the email for their business.
 * Throws with a message the owner can read when it isn't an upcoming event.
 */
export async function addLeadFromLink(url: string, businessId: string, site: string, now = new Date()): Promise<Lead> {
  const business = await getItem("businesses", businessId);
  if (!business) throw new Error("No such business");
  const existing = await getItem("leads", leadIdFor(url));
  const read = existing ?? (await readLead(url, "link", now));
  if (!read) throw new Error("That page doesn't look like an upcoming event with a date. Check the link, or try the event's own page.");
  // Pasting makes it this business's lead even if String found it first; keep any decisions already made.
  const mine = read.matches.find((m) => m.businessId === businessId);
  const lead: Lead = { ...read, matches: mine ? read.matches : [...read.matches, { businessId, score: 0, reasons: [] }] };
  const others = (await listItems("businesses")).filter((b) => b.id === businessId || lead.matches.some((m) => m.businessId === b.id));
  const matches = matchLead({ ...lead, foundBy: lead.foundBy === "search" && !mine ? "link" : lead.foundBy }, others, (id) => orderUrlFor(site, id), now);
  const saved: Lead = { ...lead, matches, status: matches.length ? "matched" : "found" };
  await putItem("leads", saved);
  if (!matches.some((m) => m.businessId === businessId)) throw new Error("That event is already over.");
  return saved;
}

// ---- Demo data ----

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Leads for the demo. One is real: eeg/hack, the NYU EEG hackathon this project was built at, read from
 * https://hack.nyueeg.org/ on 2026-12-12 (Dec 11–13, 150 builders, Bilt's NYC office, breakfast Sunday 9:00,
 * public email eeg@stern.nyu.edu). The rest are made up, labelled sandbox, and placed near Sunshine Bagels.
 */
export function seedLeads(at = new Date()): Lead[] {
  const today = nyDate(at);
  const foundAt = new Date(at.getTime() - 2 * 3_600_000).toISOString();
  const demo = (id: string, l: Omit<Lead, "id" | "url" | "foundAt" | "foundBy" | "status" | "matches" | "sandbox">): Lead => ({
    id, url: `https://sandbox.proof.example/lead/${id}`, foundAt, foundBy: "search", status: "found", matches: [], sandbox: true, ...l,
  });
  const tournament = addDays(today, 8);
  const race = addDays(today, 15);
  const staffDay = addDays(today, 6);
  const opening = addDays(today, 11);
  const leads: Lead[] = [
    demo("lead-demo-tournament", {
      kind: "sports", name: "Rivertowns youth basketball tournament", startsAt: nyTime(tournament, "08:00"), endsAt: nyTime(tournament, "18:00"),
      place: "Ardsley", headcount: 120, meals: [{ label: "Breakfast", at: nyTime(tournament, "08:00") }], organizer: "Rivertowns Youth Hoops",
      contactEmail: "director@sandbox.proof.example", summary: "A one-day youth basketball tournament in Ardsley: 12 teams, about 120 players and parents.", score: 0.6,
    }),
    demo("lead-demo-5k", {
      kind: "race", name: "Dobbs Ferry winter 5K", startsAt: nyTime(race, "09:00"), endsAt: nyTime(race, "12:00"),
      place: "Dobbs Ferry", headcount: 250, meals: [{ label: "Breakfast", at: nyTime(race, "10:00") }], organizer: "Dobbs Ferry Running Club",
      contactEmail: "race@sandbox.proof.example", summary: "A 5K along the river with a post-race breakfast for about 250 runners.", score: 0.55,
    }),
    demo("lead-demo-staff-day", {
      kind: "school", name: "Elmsford schools staff development day", startsAt: nyTime(staffDay, "08:00"), endsAt: nyTime(staffDay, "15:00"),
      place: "Elmsford", headcount: 80, meals: [{ label: "Breakfast", at: nyTime(staffDay, "07:30") }],
      summary: "A superintendent's conference day: no classes, about 80 teachers in training from 8am.", score: 0.45,
    }),
    demo("lead-demo-office", {
      kind: "office", name: "Law office opening in White Plains", startsAt: nyTime(opening, "09:00"), endsAt: nyTime(opening, "11:00"),
      place: "White Plains", headcount: 40, meals: [{ label: "Breakfast", at: nyTime(opening, "09:00") }], organizer: "Office manager",
      contactEmail: "office@sandbox.proof.example", summary: "A firm moving into new offices in White Plains, with an opening-day breakfast for 40.", score: 0.5,
    }),
  ];
  // The real one, only while it isn't over.
  if (today <= "2026-12-13")
    leads.unshift({
      id: leadIdFor("https://hack.nyueeg.org/"), kind: "hackathon", name: "eeg/hack", url: "https://hack.nyueeg.org/", foundAt, foundBy: "search",
      startsAt: "2026-12-11T18:00:00-05:00", endsAt: "2026-12-13T13:00:00-05:00", place: "837 Washington St, New York, NY", headcount: 150,
      meals: [{ label: "Breakfast", at: "2026-12-13T09:00:00-05:00" }], organizer: "NYU EEG", contactEmail: "eeg@stern.nyu.edu",
      contactSource: { url: "https://hack.nyueeg.org/", how: "event page", checkedAt: "2026-12-12T22:00:00-05:00" },
      summary: "A weekend hackathon for 150 student builders at Bilt's NYC office, Dec 11–13. Breakfast Sunday at 9am before judging.", score: 0.6,
      status: "found", matches: [],
    });
  return leads.filter((l) => !l.endsAt || Date.parse(l.endsAt) > at.getTime());
}

/** Writes the demo leads when there are none (after a re-seed). */
export async function ensureLeadSeed(at = new Date()) {
  if ((await listItems("leads")).length > 0) return false;
  for (const lead of seedLeads(at)) await putItem("leads", lead);
  return true;
}

