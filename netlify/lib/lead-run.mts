// Leads (docs/feature-leads.md). Searching for event pages with String, reading them, finding and checking
// each event's contact details, saving leads and matching them to businesses. The rules are in leads.mts.
import { getStore } from "@netlify/blobs";
import { promises as dns } from "node:dns";
import {
  bestEmail, buildLead, contactLinksIn, emailsIn, eventLinksIn, htmlToText, isEventPage, isFormUrl, isListingUrl, leadExpired, leadIdFor,
  LEAD_SCHEMA, matchLead, mentions, onPlatform, organizerLinksIn, phonesIn, readEventPage, type ExtractedLead,
} from "./leads.mts";
import type { Lead, LeadRun } from "./model.mts";
import { openLiveBrowser, type LiveBrowser } from "./string-browser.mts";
import { orderUrlFor } from "./promote.mts";
import { nyTime, nyDate } from "./seed.mts";
import { getItem, listItems, putItem } from "./store.mts";
import { blockedReason, isSandbox, resolveLink, stringCall } from "./string.mts";

/** Most event pages read per run, to bound cost and time (background functions get 15 min). */
const MAX_READ = 20;
/** Listing pages opened per run, and pages read at once. */
const MAX_LISTINGS = 4;
const AT_ONCE = 4;
/** Pages the contact search may open for one event, and web searches it may run. */
const CONTACT_PAGES = 6;
const CONTACT_SEARCHES = 2;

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
];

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
const MAX_STEPS = 80;
export type Log = (text: string, url?: string) => void;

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
  const log: Log = (text, url) => {
    run.steps = [...(run.steps ?? []), { at: new Date().toISOString(), text, ...(url && { url }) }].slice(-MAX_STEPS);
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
    if (seen.has(url) || opened >= CONTACT_PAGES || isFormUrl(url)) return null;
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
  const queries = [lead.organizer && `"${lead.organizer}" contact`, `"${lead.name}" contact email`].filter(Boolean).slice(0, CONTACT_SEARCHES) as string[];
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

/** Event pages from Google through String, for the next month. Deduped. */
async function searchLeadPages(): Promise<string[]> {
  const results = await Promise.allSettled(LEAD_QUERIES.map((query) => stringCall("/search", { query, dateRange: "month", country: "us", language: "en" })));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  const rows = (r: any): { url?: string }[] => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.results) ? r.results : []);
  const urls = await Promise.all(results.flatMap((r) => (r.status === "fulfilled" ? rows(r.value) : [])).filter((r) => r.url).map((r) => resolveLink(r.url!)));
  const seen = new Set<string>();
  return urls.filter((u) => !u.startsWith("https://request.usestring.ai/") && !seen.has(u) && seen.add(u));
}

/** Runs `fn` over `items`, `n` at a time. */
async function inBatches<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn));
}

/**
 * One lead search: find pages → open listing pages and take each event on them → skip known → read each
 * event and find its contact → keep events with a checked email or phone → match.
 * Sandbox (no key): matches the seed's leads only.
 */
export async function runLeadSearch(site: string, now = new Date()): Promise<LeadRun> {
  const run: LeadRun = { at: now.toISOString(), candidates: 0, skipped: 0, rejected: 0, saved: 0, listings: 0, noContact: 0, sandbox: isSandbox(), steps: [] };
  const { log, stop } = stepLog(run);
  let browser: LiveBrowser | undefined;
  await saveRun({ ...run, running: true });
  try {
    if (!isSandbox()) {
      // A String Browser tab reads the pages, so the owner can watch. Without one, String's fetch reads them.
      try {
        browser = await openLiveBrowser();
        if (browser.watchUrl) Object.assign(run, { watchUrl: browser.watchUrl, watchUntil: browser.watchUntil });
        log("Opened String's browser: watch it here as it reads each page");
      } catch (e) {
        log(`No live view this time (${(e as Error).message}). Reading pages without it.`);
      }
      const deps: ContactDeps = { getPage: browser ? browserPages(browser) : getPage, searchUrls, emailDomainWorks, now, log };

      log(`Searching Google for event pages (${LEAD_QUERIES.length} searches)`);
      const found = await searchLeadPages();
      run.candidates = found.length;
      const direct: string[] = [];
      const listed: string[] = [];
      const listings: string[] = [];
      for (const url of found) {
        if (isListingUrl(url)) listings.push(url);
        else if (isEventPage(url)) direct.push(url);
        else run.skipped++; // a form, or a ticketing site's page that isn't an event (donate, sponsor, a project)
      }
      log(`${found.length} results: ${listings.length} event lists and ${direct.length} event pages`);
      // A listing page isn't one event: open it and take each event it links to.
      for (const url of listings.slice(0, MAX_LISTINGS)) {
        log("Opening an event list", url);
        const page = await deps.getPage(url);
        if (!page) { run.rejected++; continue; }
        run.listings!++;
        const links = eventLinksIn(page.html, page.url);
        log(`${links.length} events on that list`);
        listed.push(...links);
      }
      run.skipped += Math.max(0, listings.length - MAX_LISTINGS);
      // Take turns between search results and events from listing pages, so both get read within the cap.
      const events = new Set<string>();
      for (let i = 0; i < Math.max(direct.length, listed.length); i++) {
        if (direct[i]) events.add(direct[i]);
        if (listed[i]) events.add(listed[i]);
      }

      const toRead: string[] = [];
      for (const url of events) {
        const id = leadIdFor(url);
        if ((await getItem("leads", id)) || (await runs().get(`rejected/${id}`)) !== null || toRead.length >= MAX_READ) run.skipped++;
        else toRead.push(url);
      }
      log(`Reading ${toRead.length} new events (${run.skipped} already seen or over today's limit)`);
      await inBatches(toRead, AT_ONCE, async (url) => {
        const id = leadIdFor(url);
        let lead: Lead | null;
        try {
          lead = await readLead(url, "search", now, deps);
        } catch (e) {
          // Couldn't open it: not a verdict on the page, so it's tried again next run.
          console.error(`leads: couldn't read ${url}:`, (e as Error).message);
          log("Couldn't open that page; it's tried again next time", url);
          run.rejected++;
          return;
        }
        if (!lead || (!lead.contactEmail && !lead.contactPhone)) {
          if (lead) run.noContact!++;
          else run.rejected++;
          log(lead ? `Dropped ${lead.name}: no email or phone found` : "Not an upcoming event", url);
          await runs().setJSON(`rejected/${id}`, { url, at: now.toISOString(), why: lead ? "no contact" : "not an upcoming event" });
          return;
        }
        await putItem("leads", lead);
        run.saved++;
        log(`New lead: ${lead.name} (${lead.contactEmail ?? lead.contactPhone})`, lead.url);
      });
    }
    await matchLeads(site, now);
  } catch (e) {
    run.error = (e as Error).message;
    console.error("leads: search failed:", run.error);
    log(`Search failed: ${run.error}`);
  } finally {
    await browser?.close();
  }
  log(run.error ? "Stopped" : `Done: ${run.saved} new ${run.saved === 1 ? "lead" : "leads"}`);
  await stop();
  // The browser has closed, so its live view is gone; the log stays.
  const { watchUrl: _w, watchUntil: _u, ...done } = run;
  await saveRun(done);
  return done;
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

