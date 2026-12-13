// Leads (docs/feature-leads.md). Searching for event pages with String, reading them, saving leads and
// matching them to businesses. The rules themselves are in leads.mts.
import { getStore } from "@netlify/blobs";
import { buildLead, leadExpired, leadIdFor, LEAD_SCHEMA, matchLead, readEventPage, htmlToText, type ExtractedLead } from "./leads.mts";
import type { Lead, LeadRun } from "./model.mts";
import { orderUrlFor } from "./promote.mts";
import { nyTime, nyDate } from "./seed.mts";
import { getItem, listItems, putItem } from "./store.mts";
import { isSandbox, resolveLink, stringCall } from "./string.mts";

/** Most pages String's extractor reads per run, to bound cost and time. */
const MAX_READ = 15;

// ---- Where to look (tune here) ----
// Event pages for the next month near our businesses: NYC and Westchester (Sunshine Bagels is in Ardsley).
// Event sites list one event per page, which String's extractor reads well.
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

// ---- Reading one page ----

/** The page's HTML, read directly (free). Null when the site refuses or times out. */
async function fetchPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ProofLeads/1.0)" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/**
 * Read an event page into a lead. String's extractor reads it when there's a key; otherwise, or if String
 * fails, a plain reading of the page with patterns (leads.mts, readEventPage). Null if it isn't an
 * upcoming event. The email is kept only if it's on the page.
 */
export async function readLead(url: string, foundBy: Lead["foundBy"], now = new Date()): Promise<Lead | null> {
  const html = await fetchPage(url);
  const pageText = html ? htmlToText(html) : undefined;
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
  if (!x && html) x = readEventPage(html);
  if (!x) throw new Error("Couldn't open that page");
  return buildLead(url, x, now, foundBy, pageText);
}

// ---- Searching ----

type SearchResult = { url?: string; title?: string };
const rowsOf = (r: any): SearchResult[] => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.results) ? r.results : []);

/** Event pages from Google through String, for the next month. Deduped. */
async function searchLeadPages(): Promise<string[]> {
  const results = await Promise.allSettled(LEAD_QUERIES.map((query) => stringCall("/search", { query, dateRange: "month", country: "us", language: "en" })));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  const urls = await Promise.all(results.flatMap((r) => (r.status === "fulfilled" ? rowsOf(r.value) : [])).filter((r) => r.url).map((r) => resolveLink(r.url!)));
  const seen = new Set<string>();
  return urls.filter((u) => !u.startsWith("https://request.usestring.ai/") && !seen.has(u) && seen.add(u));
}

/** One lead search: find pages → skip known → read → save → match. Sandbox (no key): matches the seed's leads only. */
export async function runLeadSearch(site: string, now = new Date()): Promise<LeadRun> {
  const run: LeadRun = { at: now.toISOString(), candidates: 0, skipped: 0, rejected: 0, saved: 0, sandbox: isSandbox() };
  await saveRun({ ...run, running: true });
  try {
    if (!isSandbox()) {
      const urls = await searchLeadPages();
      run.candidates = urls.length;
      let read = 0;
      for (const url of urls) {
        const id = leadIdFor(url);
        if ((await getItem("leads", id)) || (await runs().get(`rejected/${id}`)) !== null || read >= MAX_READ) { run.skipped++; continue; }
        read++;
        let lead: Lead | null;
        try {
          lead = await readLead(url, "search", now);
        } catch (e) {
          // Couldn't open it: not a verdict on the page, so it's tried again next run.
          console.error(`leads: couldn't read ${url}:`, (e as Error).message);
          run.rejected++;
          continue;
        }
        if (!lead) {
          run.rejected++;
          await runs().setJSON(`rejected/${id}`, { url, at: now.toISOString() });
          continue;
        }
        await putItem("leads", lead);
        run.saved++;
      }
    }
    await matchLeads(site, now);
  } catch (e) {
    run.error = (e as Error).message;
    console.error("leads: search failed:", run.error);
  }
  await saveRun(run);
  return run;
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

