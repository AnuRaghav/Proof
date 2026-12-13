// Leads (docs/feature-leads.md): reading event pages, checking leads and drafting the offer email.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLead, checkLead, draftLeadEmail, leadExpired, leadIdFor, matchLead, readEventPage, type ExtractedLead } from "../netlify/lib/leads.mts";
import { seedLeads } from "../netlify/lib/lead-run.mts";
import { BAKERY_ID, SUSHI_ID, buildSeed } from "../netlify/lib/seed.mts";

const now = new Date("2026-12-12T23:30:00-05:00"); // Saturday night, during the hackathon
const seed = buildSeed(now);
const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
const sushi = seed.businesses.find((b) => b.id === SUSHI_ID)!;
const orderUrl = (id: string) => `https://proof.test/#/b/${id}`;

// The parts of https://hack.nyueeg.org/ the reader relies on (as served on 2026-12-12).
const HACK_PAGE = `<html><head><title>eeg/hack</title>
<meta property="og:description" content="A weekend hackathon at the Bilt NYC office, December 11-13, 2026."></head><body>
<h1>eeg/hack</h1><p>Join 150 student builders in NYC for a weekend of creation. December 11-13, 2026 · Bilt NYC office</p>
<p>Bilt in New York 837 Washington St, New York, NY</p>
<h2>Schedule</h2>
<p>Fri, Dec 11: Kickoff 6:00pm Check-in 8:00pm Building begins, dinner</p>
<p>Sat, Dec 12: Build 9:00am Breakfast 12:30pm Lunch 7:00pm Dinner</p>
<p>Sun, Dec 13: Showcase 8:00am Submissions due 9:00am Breakfast 10:00am Demos</p>
<p>Questions? <a href="mailto:eeg@stern.nyu.edu">eeg@stern.nyu.edu</a> <img src="logo@2x.png"></p>
<script>var x = "ignore@script.example";</script></body></html>`;

const hackLead = () => buildLead("https://hack.nyueeg.org/", readEventPage(HACK_PAGE), now, "search", HACK_PAGE)!;

test("reads an event page without String: dates, place, headcount, email and the schedule's meals", () => {
  const x = readEventPage(HACK_PAGE);
  assert.equal(x.isUpcomingEvent, true);
  assert.equal(x.name, "eeg/hack");
  assert.equal(x.kind, "hackathon");
  assert.equal(x.startDate, "2026-12-11");
  assert.equal(x.endDate, "2026-12-13");
  assert.equal(x.place, "837 Washington St, New York, NY");
  assert.equal(x.headcount, 150);
  assert.equal(x.contactEmail, "eeg@stern.nyu.edu");
  assert.deepEqual(
    x.meals.map((m) => `${m.label} ${m.date} ${m.time}`),
    ["Breakfast 2026-12-12 09:00", "Lunch 2026-12-12 12:30", "Dinner 2026-12-12 19:00", "Breakfast 2026-12-13 09:00"],
  );
});

test("page text and titles are decoded", () => {
  const x = readEventPage(`<title>Holiday Hustle 5k &amp; KIDS Reindeer Fun Run</title><p>Sunday December 13, 2026 &#8211; 5K</p>`);
  assert.equal(x.name, "Holiday Hustle 5k & KIDS Reindeer Fun Run");
  assert.equal(x.startDate, "2026-12-13");
});

test("with no meals listed, short notice is judged from the start", () => {
  const lead = buildLead("https://race.test/", { isUpcomingEvent: true, name: "Winter 5K", kind: "race", startDate: "2026-12-13", place: "Dobbs Ferry", meals: [], likelihood: 0.5 }, now, "link")!;
  const check = checkLead(lead, bakery, now);
  assert.ok(check.ok && check.shortNotice);
  assert.ok(check.match.warnings!.some((w) => w.startsWith("It starts in")));
  assert.doesNotMatch(draftLeadEmail(lead, bakery, check, orderUrl(bakery.id), now).body, /We need 48 hours/);
});

test("a lead keeps only meals still to come, and an id from its URL", () => {
  const lead = hackLead();
  assert.equal(lead.id, leadIdFor("https://hack.nyueeg.org"), "trailing slash doesn't make a new lead");
  assert.deepEqual(lead.meals, [{ label: "Breakfast", at: "2026-12-13T09:00:00-05:00" }]);
  assert.equal(lead.contactEmail, "eeg@stern.nyu.edu");
});

test("an email that isn't on the page is dropped, never guessed", () => {
  const x: ExtractedLead = { ...readEventPage(HACK_PAGE), contactEmail: "info@nyu.edu" };
  assert.equal(buildLead("https://hack.nyueeg.org/", x, now, "search", HACK_PAGE)!.contactEmail, undefined);
  assert.equal(buildLead("https://hack.nyueeg.org/", { ...x, contactEmail: "not an email" }, now, "search")!.contactEmail, undefined);
});

test("finished events and undated search results aren't leads", () => {
  const x = readEventPage(HACK_PAGE);
  assert.equal(buildLead("https://a.test/", x, new Date("2026-12-20T12:00:00Z")), null, "over");
  assert.equal(buildLead("https://a.test/", { ...x, startDate: null, endDate: null }, now, "search"), null, "no date, found by search");
  assert.ok(buildLead("https://a.test/", { ...x, startDate: null, endDate: null }, now, "link"), "no date, pasted by the owner: kept");
  assert.equal(buildLead("https://a.test/", { ...x, isUpcomingEvent: false }, now), null);
});

test("the bagel shop gets the hackathon breakfast, with short notice and distance as warnings", () => {
  const check = checkLead(hackLead(), bakery, now);
  assert.ok(check.ok);
  assert.ok(check.match.reasons.includes("about 150 people"));
  assert.ok(check.match.reasons.includes("public email: eeg@stern.nyu.edu"));
  assert.ok(check.shortNotice, "breakfast is ~10 h away; the shop needs 48 h");
  assert.ok(check.match.warnings!.some((w) => /outside your 5 mi delivery radius/.test(w)));
});

test("a small event far away isn't offered from a search, but is from a pasted link", () => {
  const small = { ...hackLead(), headcount: 30 };
  assert.equal(checkLead(small, bakery, now).ok, false);
  assert.equal(checkLead({ ...small, foundBy: "link" }, bakery, now).ok, true);
});

test("a shop that doesn't make breakfast isn't offered a breakfast-only event", () => {
  const check = checkLead(hackLead(), sushi, now);
  assert.equal(check.ok, false);
});

test("the email quotes the menu, is addressed to the public email, and offers their next event", () => {
  const lead = hackLead();
  const check = checkLead(lead, bakery, now);
  assert.ok(check.ok);
  const email = draftLeadEmail(lead, bakery, check, orderUrl(bakery.id), now);
  assert.equal(email.to, "eeg@stern.nyu.edu");
  assert.equal(email.status, "drafted");
  assert.match(email.subject, /Breakfast for eeg\/hack from Sunshine Bagels/);
  assert.match(email.body, /runs until Sun, Dec 13/);
  assert.match(email.body, /about 150 people/);
  assert.match(email.body, /next event/);
  assert.match(email.body, /pickup or delivery for a fee/);
  assert.ok(email.body.includes(orderUrl(bakery.id)));
  const prices = new Map(bakery.menu.map((m) => [m.id, m.priceCents]));
  assert.equal(email.totalCents, email.items.reduce((s, i) => s + prices.get(i.menuItemId)! * i.quantity, 0));
  const fed = email.items.reduce((s, i) => s + bakery.menu.find((m) => m.id === i.menuItemId)!.serves * i.quantity, 0);
  assert.ok(fed >= 150, "the quote feeds everyone");
});

test("matching keeps an email the owner already approved", () => {
  const lead = hackLead();
  const [first] = matchLead(lead, [bakery, sushi], orderUrl, now);
  assert.equal(first.businessId, bakery.id);
  const approved = { ...lead, matches: [{ ...first, email: { ...first.email!, body: "edited", status: "approved" as const } }] };
  const [again] = matchLead(approved, [bakery], orderUrl, now);
  assert.equal(again.email!.body, "edited");
});

test("demo leads match the bagel shop, are labelled sandbox, and expire after the event", () => {
  const leads = seedLeads(now);
  assert.ok(leads.some((l) => l.url === "https://hack.nyueeg.org/" && !l.sandbox), "the real hackathon, while it runs");
  assert.ok(leads.filter((l) => l.url !== "https://hack.nyueeg.org/").every((l) => l.sandbox));
  for (const lead of leads) assert.ok(matchLead(lead, [bakery], orderUrl, now).length, `${lead.name} matches the bagel shop`);
  assert.equal(seedLeads(new Date("2026-12-14T12:00:00Z")).some((l) => l.url === "https://hack.nyueeg.org/"), false);
  assert.equal(leadExpired(hackLead(), new Date("2026-12-14T12:00:00Z")), true);
});
