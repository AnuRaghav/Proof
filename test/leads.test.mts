// Leads (docs/feature-leads.md): reading event pages, checking leads and drafting the offer email.
import assert from "node:assert/strict";
import { test } from "node:test";
import { findContact, readLead, seedLeads, type ContactDeps, type Page } from "../netlify/lib/lead-run.mts";
import {
  bestEmail, buildLead, checkLead, draftLeadEmail, emailsIn, eventLinksIn, htmlToText, isEventPage, isFormUrl, isListingUrl, leadExpired, leadIdFor,
  matchLead, mentions, organizerLinksIn, phonesIn, readEventPage, validPhone, type ExtractedLead,
} from "../netlify/lib/leads.mts";
import { BAKERY_ID, SUSHI_ID, buildSeed } from "../netlify/lib/seed.mts";
import { isSocialPost, placeWithTown, readListing, sameEvent, sameUrl, socialSite } from "../netlify/lib/leads.mts";
import { readSocial } from "../netlify/lib/lead-run.mts";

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

test("dates with times, as String's extractor returns them, are read", () => {
  const lead = buildLead("https://dw.test/", { isUpcomingEvent: true, name: "DeveloperWeek New York 2027 Hackathon", startDate: "2027-05-31T10:00:00-04:00", endDate: "2027-06-17T16:00:00-04:00", meals: [{ label: "Lunch", date: "2027-05-31T12:30:00-04:00" }], likelihood: 0.8 }, now, "search");
  assert.equal(lead?.startsAt, "2027-05-31T10:00:00-04:00");
  assert.equal(lead?.endsAt, "2027-06-17T23:00:00-04:00");
  assert.deepEqual(lead?.meals, [{ label: "Lunch", at: "2027-05-31T12:30:00-04:00" }]);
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

test("a find String can't place isn't offered; a pasted link is, with a warning", () => {
  const nowhere = { ...hackLead(), place: undefined, name: "Ugly Sweater Bar Crawl", summary: "Bar crawl with prizes" };
  assert.equal(checkLead(nowhere, bakery, now).ok, false);
  const pasted = checkLead({ ...nowhere, foundBy: "link" }, bakery, now);
  assert.ok(pasted.ok && pasted.match.warnings!.includes("Couldn't tell where it is from the page"));
});

test("a meal named in the event's title counts when the page has no schedule", () => {
  const lead = buildLead("https://wca.test/", { isUpcomingEvent: true, name: "WCA Annual Business Breakfast", startDate: "2027-01-21T07:30:00-05:00", place: "White Plains", meals: [], likelihood: 0.6 }, now, "search")!;
  assert.deepEqual(lead.meals, [{ label: "Breakfast", at: "2027-01-21T07:30:00-05:00" }]);
  assert.equal(checkLead(lead, sushi, now).ok, false, "a sushi shop isn't offered a breakfast");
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

test("the only seeded lead is the real hackathon: it matches the bagel shop and expires after the event", () => {
  const leads = seedLeads(now);
  assert.deepEqual(leads.map((l) => l.url), ["https://hack.nyueeg.org/"]);
  assert.ok(!leads[0].sandbox);
  assert.ok(matchLead(leads[0], [bakery], orderUrl, now).length, "matches the bagel shop");
  assert.equal(seedLeads(new Date("2026-12-14T12:00:00Z")).some((l) => l.url === "https://hack.nyueeg.org/"), false);
  assert.equal(leadExpired(hackLead(), new Date("2026-12-14T12:00:00Z")), true);
});

// ---- Listing pages and contact details ----

test("listing pages and forms are told apart from single-event pages", () => {
  assert.ok(isListingUrl("https://www.eventbrite.com/d/ny--white-plains/events--this-month/"));
  assert.ok(isListingUrl("https://www.eventbrite.com/d/united-states--new-york/westchester-county/?page=37"));
  assert.ok(isListingUrl("https://luma.com/nyc"));
  assert.ok(!isListingUrl("https://www.eventbrite.com/e/wca-annual-business-breakfast-tickets-2005725282312"));
  assert.ok(!isListingUrl("https://luma.com/cqpnjuta"));
  assert.ok(isFormUrl("https://runsignup.com/Race/Register?raceId=121117&fundraiserTeamId=3477324"));
  assert.ok(!isFormUrl("https://runsignup.com/Race/NY/DobbsFerry/DobbsFerryHolidayHustle5k"));
  // On ticketing sites only event pages are read: not donations, sponsors or project pages.
  assert.ok(isEventPage("https://runsignup.com/Race/NY/DobbsFerry/DobbsFerryHolidayHustle5k"));
  assert.ok(!isEventPage("https://runsignup.com/Race/121117/Donate/ZhHHZQgnFzVQ8qf2"));
  assert.ok(!isEventPage("https://devpost.com/software/qsl"));
  assert.ok(isEventPage("https://uxc-fall-2026-design-a-thon.devpost.com/"));
  assert.ok(isEventPage("https://luma.com/hr-hack-nyc-2.0?utm_source=x"));
  assert.ok(isEventPage("https://hack.nyueeg.org/"), "an event's own site");
});

test("a ticketing site's phone number is never taken as the organiser's", async () => {
  const lead = { ...hackLead(), name: "Winter Dash 5K", organizer: undefined, url: "https://runsignup.com/Race/NY/Ardsley/WinterDash" };
  const p: Page = { url: lead.url, html: "Winter Dash 5K. Questions? Call RunSignup at (843) 555-2000 or (914) 693-2000.", text: "Winter Dash 5K. Questions? Call RunSignup at (843) 555-2000 or (914) 693-2000." };
  assert.equal(await findContact(lead, p, deps()), null);
});

test("a listing page yields each event it links to, once, without query strings", () => {
  const html = `<a href="/e/breakfast-club-tickets-123?aff=ebdssbdestsearch">A</a>
    <a href="https://www.eventbrite.com/e/breakfast-club-tickets-123">A again</a>
    <a href="https://www.eventbrite.com/e/5k-fun-run-tickets-456#tickets">B</a>
    <a href="https://www.eventbrite.com/d/ny--ardsley/events/?page=2">next page</a>
    <a href="https://luma.com/cqpnjuta">C</a> <a href="https://luma.com/discover">discover</a>
    <a href="https://runsignup.com/Race/NY/Ardsley/WinterDash">D</a> <a href="https://runsignup.com/Race/Register?raceId=1">form</a>`;
  assert.deepEqual(eventLinksIn(html, "https://www.eventbrite.com/d/ny--ardsley/events/"), [
    "https://www.eventbrite.com/e/breakfast-club-tickets-123",
    "https://www.eventbrite.com/e/5k-fun-run-tickets-456",
    "https://luma.com/cqpnjuta",
    "https://runsignup.com/Race/NY/Ardsley/WinterDash",
  ]);
});

test("emails and phone numbers are read from pages, and junk is dropped", () => {
  const html = `<a href="mailto:Info@RiverRunners.org?subject=hi">Email us</a> race@riverrunners.org
    noreply@riverrunners.org you@example.com support@eventbrite.com logo@2x.png
    <a href="tel:+1-914-555-0142">call</a> Call (914) 693-2000 or 212-555-0100. Order #1234567890.`;
  assert.deepEqual(emailsIn(html), ["info@riverrunners.org", "race@riverrunners.org"]);
  assert.deepEqual(phonesIn(html), ["(914) 693-2000"], "555-01xx and order numbers aren't phones");
  assert.equal(validPhone("1 (212) 123-4567"), undefined, "exchange can't start with 1");
  assert.equal(validPhone("+1 914.948.5689"), "(914) 948-5689");
  assert.equal(validPhone("(800) 283-7800"), undefined, "toll-free: a company's support line");
  assert.equal(bestEmail(["jsmith@gmail.com", "info@riverrunners.org"], "https://riverrunners.org/"), "info@riverrunners.org");
});

test("organiser links: ticketing profiles and outside websites, never the platform's own sites", () => {
  const html = `<a href="/o/westchester-county-association-25788747367">WCA</a>
    <a href="https://www.westchester.org/">Website</a> <a href="https://www.facebook.com/TheWCA">fb</a>
    <a href="https://www.eventbritecareers.com/">careers</a> <a href="https://cdn.evbstatic.com/x.png">img</a>`;
  assert.deepEqual(organizerLinksIn(html, "https://www.eventbrite.com/e/x-123"), {
    profiles: ["https://www.eventbrite.com/o/westchester-county-association-25788747367"],
    websites: ["https://www.westchester.org/"],
  });
});

test("contact details only count from a page about the event or organiser", () => {
  const lead = { name: "Winter Dash 5K", organizer: "River Runners", url: "https://www.eventbrite.com/e/winter-dash-1" };
  assert.ok(mentions("Join River Runners for coffee", lead, "https://riverrunners.org/"));
  assert.ok(!mentions("Best pizza in town", lead, "https://pizza.example/"));
  assert.ok(mentions("anything", { ...lead, url: "https://winterdash.org/" }, "https://winterdash.org/contact"), "the event's own site");
});

// A small web for the contact search: an Eventbrite event page with no contact, the organiser's profile,
// their website, and its contact page.
const WEB: Record<string, string> = {
  "https://www.eventbrite.com/e/winter-dash-1": `<h1>Winter Dash 5K</h1> Organized by <a href="/o/river-runners-99">River Runners</a>`,
  "https://www.eventbrite.com/o/river-runners-99": `River Runners <a href="https://riverrunners.org/">Website</a> <a href="https://www.facebook.com/rr">fb</a>`,
  "https://riverrunners.org/": `<h1>River Runners</h1> <a href="/contact-us">Contact</a> <a href="/races">Races</a>`,
  "https://riverrunners.org/contact-us": `River Runners, Dobbs Ferry. Email <a href="mailto:info@riverrunners.org">info@riverrunners.org</a> or call (914) 693-2000.`,
  "https://unrelated.example/": `Pizza night! pizza@unrelated.example`,
};
const page = (url: string): Page | null => (WEB[url] ? { url, html: WEB[url], text: htmlToText(WEB[url]) } : null);
const deps = (over: Partial<ContactDeps> = {}): ContactDeps & { opened: string[] } => {
  const opened: string[] = [];
  return { opened, getPage: async (u) => (opened.push(u), page(u)), searchUrls: async () => [], emailDomainWorks: async () => true, now, ...over };
};
const dash = { ...hackLead(), name: "Winter Dash 5K", organizer: "River Runners", url: "https://www.eventbrite.com/e/winter-dash-1", contactEmail: undefined };

test("the contact search follows the organiser's profile to their website's contact page", async () => {
  const d = deps();
  const c = await findContact(dash, page(dash.url), d);
  assert.deepEqual(c && { email: c.email, phone: c.phone, url: c.source.url, how: c.source.how }, {
    email: "info@riverrunners.org", phone: "(914) 693-2000", url: "https://riverrunners.org/contact-us", how: "organiser's website",
  });
  assert.ok(!d.opened.some((u) => u.includes("facebook")), "social pages aren't opened");
});

test("an email whose domain doesn't accept mail is dropped; the phone still counts", async () => {
  const c = await findContact(dash, page(dash.url), deps({ emailDomainWorks: async () => false }));
  assert.equal(c?.email, undefined);
  assert.equal(c?.phone, "(914) 693-2000");
});

test("a web search result only counts if it names the event or organiser", async () => {
  const bare = { ...dash, url: "https://www.eventbrite.com/e/bare-2" };
  WEB[bare.url] = "<h1>Winter Dash 5K</h1>";
  assert.equal(await findContact(bare, page(bare.url), deps({ searchUrls: async () => ["https://unrelated.example/"] })), null);
  const found = await findContact(bare, page(bare.url), deps({ searchUrls: async () => ["https://unrelated.example/", "https://riverrunners.org/contact-us"] }));
  assert.equal(found?.source.how, "web search");
  assert.equal(found?.email, "info@riverrunners.org");
});

test("a read lead carries only checked contact details", async () => {
  WEB["https://hack.nyueeg.org/"] = HACK_PAGE;
  const ok = await readLead("https://hack.nyueeg.org/", "search", now, deps());
  assert.equal(ok?.contactEmail, "eeg@stern.nyu.edu");
  assert.equal(ok?.contactSource?.how, "event page");
  const bad = await readLead("https://hack.nyueeg.org/", "search", now, deps({ emailDomainWorks: async () => false }));
  assert.equal(bad?.contactEmail, undefined, "the page's email is dropped when its domain doesn't take mail");
});

test("a phone-only lead matches, with a note to call", () => {
  const check = checkLead({ ...hackLead(), contactEmail: undefined, contactPhone: "(914) 693-2000" }, bakery, now);
  assert.ok(check.ok);
  assert.ok(check.match.reasons.includes("phone: (914) 693-2000"));
  assert.ok(check.match.warnings!.some((w) => /call them/.test(w)));
});

// What String's extractor returned for the WCA breakfast on Eventbrite (2026-12-13), and the page's text.
const WCA_TEXT = "WCA Annual Business Breakfast featuring the Westchester County Executive by Westchester County Association New York Athletic Club - Travers Island · Pelham Manor, NY Thursday, January 21, 2027 • 8 AM - 10 AM";
const wcaLead = () =>
  buildLead(
    "https://www.eventbrite.com/e/wca-annual-business-breakfast-tickets-2005725282312",
    {
      isUpcomingEvent: true, name: "WCA Annual Business Breakfast featuring the Westchester County Executive", kind: "conference",
      startDate: "2027-01-21", startTime: "08:00", place: "New York Athletic Club - Travers Island",
      meals: [{ label: "Thursday, January 21, 2027 • 8 AM - 10 A", date: "2027-01-21" }], likelihood: 0.6,
    },
    now, "search", WCA_TEXT,
  )!;

test("the town printed after a venue name places it", () => {
  assert.equal(placeWithTown("New York Athletic Club - Travers Island", WCA_TEXT), "New York Athletic Club - Travers Island, Pelham Manor");
  assert.equal(placeWithTown("837 Washington St, New York, NY", "anything"), "837 Washington St, New York, NY", "already placed");
  assert.equal(placeWithTown("Somewhere Hall", "Somewhere Hall, Springfield"), "Somewhere Hall", "no known town near it");
});

test("a date line isn't a meal; the meal in the title is used, at its own time", () => {
  assert.deepEqual(wcaLead().meals, [{ label: "Breakfast", at: "2027-01-21T08:00:00-05:00" }]);
});

test("a breakfast with no time starts with the event, whatever it's called", () => {
  const x = { isUpcomingEvent: true, name: "WCA Annual Business Breakfast", startDate: "2027-01-21", startTime: "07:30", place: "Pelham Manor", likelihood: 0.6 };
  const meals = (label: string) => buildLead("https://wca.test/", { ...x, meals: [{ label, date: "2027-01-21" }] }, now, "search")!.meals;
  assert.equal(meals("Continental breakfast buffet/networking")[0].at, "2027-01-21T07:30:00-05:00");
  assert.equal(meals("Networking lunch")[0].at, "2027-01-21T12:00:00-05:00");
});

test("a find past the delivery radius shows up to the owner's lead distance, with a warning", () => {
  const lead = wcaLead();
  const shown = checkLead(lead, bakery, now); // Pelham Manor is about 8 mi from Ardsley; delivery is 5 mi, leads 15
  assert.ok(shown.ok, JSON.stringify(shown));
  assert.ok(shown.match.warnings!.some((w) => /outside your 5 mi delivery radius/.test(w)));
  assert.ok(shown.match.reasons.some((r) => r.startsWith("Breakfast Thu, Jan 21")));
  assert.equal(checkLead(lead, { ...bakery, leadRadiusMiles: 5 }, now).ok, false, "the owner chose 5 mi");
  const far = { ...lead, place: "Peekskill" }; // about 19 mi
  assert.equal(checkLead(far, bakery, now).ok, false);
  assert.ok(checkLead(far, { ...bakery, leadRadiusMiles: 25 }, now).ok);
});

test("the same page under tracking links is one page, and one lead", () => {
  const plain = "https://www.eventbrite.com/e/wca-annual-business-breakfast-tickets-2005725282312";
  for (const v of [`${plain}?aff=ebdssbdestsearch`, `${plain}/`, `${plain}#tickets`, `${plain}?utm_source=google&utm_medium=cpc`, plain.replace("https://www.eventbrite.com", "https://WWW.Eventbrite.com")]) {
    assert.equal(sameUrl(v), sameUrl(plain), v);
    assert.equal(leadIdFor(v), leadIdFor(plain), v);
  }
  assert.notEqual(sameUrl("https://example.com/events?id=1"), sameUrl("https://example.com/events?id=2"), "real parameters count");
});

test("the same event under two links is one event", () => {
  const a = { name: "WCA Annual Business Breakfast", startsAt: "2027-01-21T08:00:00-05:00" };
  assert.ok(sameEvent(a, { name: "WCA annual business breakfast!", startsAt: "2027-01-21T07:30:00-05:00" }));
  assert.ok(!sameEvent(a, { name: "WCA Annual Business Breakfast", startsAt: "2028-01-20T08:00:00-05:00" }), "next year's is another event");
  assert.ok(!sameEvent({ name: "Open house" }, { name: "Open house" }), "no dates: can't tell");
});

// A Facebook event as String's Google search listed it on 2026-12-13 (the date moved to 2027 to keep it upcoming).
const FB = {
  url: "https://www.facebook.com/events/harrison-meadows-country-club/westchester-childrens-association-20th-annual-advocacy-breakfast/1477939504240567/",
  title: "Westchester Children's Association 20th Annual Advocacy ...",
  snippet: "Public · Hosted by Westchester Children's Association ; Tuesday, October 20, 2027 at 8:00AM EDT ; Harrison Meadows Country Club",
};

test("social links: posts and events count, profiles and other sites don't", () => {
  assert.equal(socialSite(FB.url), "facebook");
  assert.ok(isSocialPost(FB.url));
  assert.ok(isSocialPost("https://www.instagram.com/p/DAbc123/"));
  assert.ok(!isSocialPost("https://www.instagram.com/partylikeaguest/"), "a profile");
  assert.ok(!isSocialPost("https://www.facebook.com/login/"));
  assert.equal(socialSite("https://www.eventbrite.com/e/x-123"), undefined);
});

test("a Facebook event is read from Google's listing", () => {
  const x = readListing(FB);
  assert.equal(x.isUpcomingEvent, true);
  assert.equal(x.startDate, "2027-10-20");
  assert.equal(x.startTime, "08:00");
  assert.equal(x.organizer, "Westchester Children's Association");
  assert.equal(x.place, "Harrison Meadows Country Club");
  const lead = buildLead(FB.url, x, now, "search")!;
  assert.deepEqual(lead.meals, [{ label: "Breakfast", at: "2027-10-20T08:00:00-04:00" }], "the meal in the name, at the start");
});

test("a social post is never opened: its contact comes from the organiser's own website", async () => {
  const opened: string[] = [];
  const pages: Record<string, string> = {
    "https://wca4kids.org/contact": "<p>Westchester Children's Association · 470 Mamaroneck Ave, White Plains · info@wca4kids.org · (914) 946-7676</p>",
  };
  const deps: ContactDeps = {
    now,
    emailDomainWorks: async () => true,
    getPage: async (url) => { opened.push(url); return pages[url] ? { url, html: pages[url], text: htmlToText(pages[url]) } : null; },
    searchUrls: async () => ["https://www.facebook.com/wca4kids", "https://wca4kids.org/contact"],
  };
  const lead = (await readSocial(FB, now, deps))!;
  assert.equal(lead.contactEmail, "info@wca4kids.org");
  assert.equal(lead.contactSource?.url, "https://wca4kids.org/contact");
  assert.ok(!opened.some((u) => /facebook|instagram/.test(u)), `opened: ${opened.join(", ")}`);
});

test("an email printed in the listing is used when its domain takes mail", async () => {
  const withEmail = { ...FB, snippet: FB.snippet + " · RSVP to events@wca4kids.org" };
  const deps: ContactDeps = { now, emailDomainWorks: async () => true, getPage: async () => null, searchUrls: async () => [] };
  const lead = (await readSocial(withEmail, now, deps))!;
  assert.equal(lead.contactEmail, "events@wca4kids.org");
  assert.equal(lead.contactSource?.url, FB.url);
  const bad = (await readSocial(withEmail, now, { ...deps, emailDomainWorks: async () => false }))!;
  assert.equal(bad.contactEmail, undefined);
});

test("a Facebook event title gives its town, organiser and date", () => {
  const x = readListing({
    url: "https://www.facebook.com/events/1234567890/",
    title: "Westchester Annual Gala in White Plains, NY on Jan 23, 2027",
    snippet: "Event in White Plains, NY by TCF USA Westchester, NY Chapter on Saturday, January 23 2027. ... Jan. 23. Westchester Annual Gala. Copy link. More. Public",
  });
  assert.equal(x.name, "Westchester Annual Gala");
  assert.equal(x.place, "White Plains, NY");
  assert.equal(x.organizer, "TCF USA Westchester, NY Chapter");
  assert.equal(x.startDate, "2027-01-23");
  const repost = readListing({ url: "https://www.facebook.com/events/42/", title: "2027 Annual Awards Dinner in White Plains, NY on Jan 30, 2027", snippet: "Networking event in White Plains, NY by Eventbrite on Saturday, January 30 2027." });
  assert.equal(repost.organizer, null, "Eventbrite reposted it: not the organiser");
});

test("social posts that won't eat are left out, and map sites' addresses never count", () => {
  const sale = readListing({ url: "https://www.facebook.com/events/7/", title: "Annual ZWILLING Warehouse Sale! Our biggest event of the year!", snippet: "Networking event in North White Plains, NY by Eventbrite on Sunday, December 27 2026." });
  assert.equal(sale.isUpcomingEvent, false);
  assert.deepEqual(emailsIn("<p>help@mapquest.com · events@wca4kids.org · info@yelp.com</p>"), ["events@wca4kids.org"]);
});


test("approving a lead email swaps its menu link for the invoice link", async () => {
  const { withPayLink } = await import("../netlify/lib/leads.mts");
  const body = "Hi,\n\nMenu and ordering: https://x/#/b/shop\n\nThanks,";
  assert.equal(withPayLink(body, "https://whop.com/pay/inv_1"), "Hi,\n\nOrder and pay online (Whop has emailed you this invoice too): https://whop.com/pay/inv_1\n\nThanks,");
  // An owner who deleted the line still gets the link, at the end.
  assert.match(withPayLink("Hi,\n\nThanks,", "https://whop.com/pay/inv_1"), /Thanks,\n\nOrder and pay online .*inv_1$/);
  // Sandbox: no invoice went out, so the line doesn't claim one; and a second swap replaces the first.
  assert.equal(withPayLink(withPayLink(body, "https://whop.com/pay/inv_1"), "/#/o/d-1", false), "Hi,\n\nOrder and pay online: /#/o/d-1\n\nThanks,");
});
