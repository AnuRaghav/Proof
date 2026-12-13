// Sandbox data from design/brief-catering-requests.md. Every record is marked sandbox.
// The main business is Sunshine Bagels in Ardsley, NY (our launch shop). Its address and hours are real;
// its catering menu, prices, rules and every request and order here are placeholders until the owners confirm them.
// Times are worked out from the moment the seed runs, so the story countdown and "next Friday"
// are right whenever it is seeded. Re-seed (POST /api/seed) before a demo to reset them.
//
// The numbers are built so the code that counts them gets the brief's figures for the last 30 days:
// 41 requests found, 11 matched to the bakery (2 are real public posts), 6 replies sent, 3 orders won, $512.
// Shared file: tracks may add to it, not rename or remove (BUILD_PLAN.md, "Contracts").
import type { Business, CateringRequest, Draft, Match, Order, Outcome, RawPost, SourceKind } from "./model.mts";
import { planPromoCodes } from "./offers.mts";
import { clearStore, listItems, putItem } from "./store.mts";

export const BAKERY_ID = "sandbox-sunshine-bagels";
export const SUSHI_ID = "sandbox-hartsdale-sushi";

const TZ = "America/New_York";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---- New York dates ----

/** YYYY-MM-DD in New York. */
export const nyDate = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: TZ });

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 Sunday … 6 Saturday

/** "2026-12-18T08:00:00-05:00": a New York wall-clock time with its offset. */
export function nyTime(date: string, hhmm: string): string {
  const guess = new Date(`${date}T${hhmm}:00Z`);
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" })
    .formatToParts(guess)
    .find((p) => p.type === "timeZoneName")!.value; // "GMT-5"
  const [, sign, h, m] = name.match(/GMT([+-])(\d+)(?::(\d+))?/) ?? ["", "-", "5", "0"];
  return `${date}T${hhmm}:00${sign}${h.padStart(2, "0")}:${(m ?? "0").padStart(2, "0")}`;
}

/** "Dec 18" and "Fri Dec 18". */
const short = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayShort = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** The first given weekday at least `minDays` after today. */
const nextWeekday = (today: string, day: number, minDays: number) => {
  let d = addDays(today, minDays);
  while (weekday(d) !== day) d = addDays(d, 1);
  return d;
};

// ---- Businesses ----

function businesses(today: string): Business[] {
  // The next Dec 24–25 that hasn't passed.
  const year = Number(today.slice(0, 4)) + (today > `${today.slice(0, 4)}-12-25` ? 1 : 0);
  return [
    {
      id: BAKERY_ID,
      name: "Sunshine Bagels",
      cuisines: ["bagels", "breakfast", "bakery", "doughnuts", "sandwiches", "coffee"],
      // 717 Saw Mill River Rd, Ardsley, NY 10502. Open Mon–Sat 5:30am–4pm, Sun 6am–3pm.
      location: { lat: 41.0127, lng: -73.8464, label: "Ardsley" },
      deliveryRadiusMiles: 5, // placeholder: the shop is pickup-only today; confirm with the owners
      menu: [
        { id: "bagel-platter-12", name: "Bagel platter for 12 (a dozen bagels, 2 cream cheeses)", priceCents: 6500, serves: 12, noticeHours: 48, diets: ["vegetarian"] },
        { id: "doughnut-box", name: "Doughnut box (a dozen)", priceCents: 4800, serves: 12, noticeHours: 48, diets: ["vegetarian"] },
        { id: "coffee-traveler", name: "Coffee traveler", priceCents: 3200, serves: 10, noticeHours: 48, diets: [] },
        { id: "rainbow-party-platter", name: "Rainbow bagel party platter", priceCents: 9500, serves: 30, noticeHours: 72, diets: ["vegetarian"] },
        { id: "brunch-spread-40", name: "Brunch spread for 40 (bagels, spreads, lox, whitefish salad)", priceCents: 29000, serves: 40, noticeHours: 48, diets: [] },
      ],
      minOrderCents: 6000,
      minNoticeHours: 48,
      blockedDates: [`${year}-12-24`, `${year}-12-25`],
      // Placeholders until the owners say: a quarter down on orders of $250 or more, and 10% off a first order.
      deposit: { percent: 25, fromCents: 25000 },
      promoCodes: planPromoCodes({ name: "Sunshine Bagels" }, 10),
      sandbox: true,
    },
    {
      id: SUSHI_ID,
      name: "Hartsdale demo sushi",
      cuisines: ["sushi", "japanese"],
      location: { lat: 41.0190, lng: -73.7987, label: "Hartsdale" },
      deliveryRadiusMiles: 3,
      menu: [
        { id: "sushi-platter-10", name: "Sushi platter for 10", priceCents: 12000, serves: 10, noticeHours: 48, diets: [] },
        { id: "hand-roll-set-20", name: "Hand roll set for 20", priceCents: 21000, serves: 20, noticeHours: 48, diets: [] },
        { id: "veggie-roll-platter", name: "Veggie roll platter for 10", priceCents: 9500, serves: 10, noticeHours: 48, diets: ["vegetarian", "vegan"] },
      ],
      minOrderCents: 8000,
      minNoticeHours: 48,
      blockedDates: [],
      sandbox: true,
    },
  ];
}

// ---- Requests ----

type Spec = {
  id: string;
  source: SourceKind;
  /** A real public post's address. Without one the post is made up and gets a sandbox address. */
  url?: string;
  text: string;
  /** How long ago it was posted, in ms. Found two minutes later. */
  ago: number;
  wants: CateringRequest["wants"];
  score: number;
  status: CateringRequest["status"];
  matches: Match[];
};

const draft = (id: string, message: string, items: Draft["items"], totalCents: number, status: Draft["status"], decidedAt?: string): Draft => ({
  id,
  message,
  items,
  totalCents,
  status,
  ...(status !== "drafted" && { approvedBy: status === "declined" ? undefined : "app", decidedAt, paymentUrl: status === "declined" ? undefined : `/#/o/${id}` }),
});

function toRequest(s: Spec, now: number): CateringRequest {
  const postedAt = new Date(now - s.ago).toISOString();
  return {
    id: s.id,
    source: s.source,
    url: s.url ?? `https://sandbox.proof.example/${s.source}/${s.id}`,
    postedAt,
    foundAt: new Date(now - s.ago + 2 * 60_000).toISOString(),
    text: s.text,
    wants: s.wants,
    score: s.score,
    status: s.status,
    matches: s.matches,
    sandbox: true,
  };
}

/** The whole sandbox data set, as of `at`. Pure: nothing is written. */
export function buildSeed(at = new Date()) {
  const now = at.getTime();
  const today = nyDate(at);
  const iso = (ms: number) => new Date(ms).toISOString();

  // The three demo requests from the brief.
  const friday = nextWeekday(today, 5, 4); // "next Friday"
  const saturday = addDays(friday, 1); // "next Saturday"
  const cakeDay = addDays(today, 7);

  const demo: Spec[] = [
    {
      id: "req-demo-breakfast",
      source: "social_story",
      text: "Planning a team breakfast for ~30 people next Friday at our Elmsford office, any bagel place nearby that caters??",
      ago: 22 * 60_000,
      wants: { food: "breakfast catering", headcount: 30, eventAt: nyTime(friday, "08:00"), place: "Elmsford", diets: [] },
      score: 0.86,
      status: "matched",
      matches: [
        {
          businessId: BAKERY_ID,
          score: 0.92,
          reasons: ["makes bagel platters", "2.6 mi away", `free ${short(friday)}`],
          draft: draft(
            "d-demo-breakfast",
            `Hi! Sunshine Bagels in Ardsley here, about 10 minutes from Elmsford. We can do breakfast for 30 on ${dayShort(friday)}: 3 bagel platters (3 dozen bagels, 6 cream cheeses) and 3 coffee travelers, $291, ready from 7am. You can order and pay here:`,
            [{ menuItemId: "bagel-platter-12", quantity: 3 }, { menuItemId: "coffee-traveler", quantity: 3 }],
            29100,
            "drafted",
          ),
        },
      ],
    },
    {
      id: "req-demo-cake",
      source: "forum",
      text: `Need bagels and spreads for about 30 for a shiva on ${short(cakeDay)} in Dobbs Ferry, gluten-free options if possible.`,
      ago: 3 * HOUR,
      wants: { food: "bagel platters", headcount: 30, eventAt: nyTime(cakeDay, "10:00"), place: "Dobbs Ferry", diets: ["gluten-free"] },
      score: 0.74,
      status: "matched",
      matches: [
        {
          businessId: BAKERY_ID,
          score: 0.71,
          reasons: ["makes bagel platters", "1.9 mi away"],
          warnings: ["no gluten-free bagels on the menu"],
          draft: draft(
            "d-demo-cake",
            `Hi, we're so sorry for your loss. Sunshine Bagels in Ardsley can put together a platter for 30 for ${dayShort(cakeDay)}, ready from 7am ($95). We don't have gluten-free bagels on our menu; would regular bagels work, or would you like us to quote something gluten-free?`,
            [{ menuItemId: "rainbow-party-platter", quantity: 1 }],
            9500,
            "drafted",
          ),
        },
      ],
    },
    // Two real public posts from r/Westchester, word for word as String's search returned them, so the
    // owner can open the original. Their posted times here are sandbox times, not Reddit's.
    {
      id: "req-real-wrap-platter",
      source: "forum",
      url: "https://www.reddit.com/r/Westchester/comments/1cy2dg6/lower_westchester_catering/",
      text: "Hi! We're looking to get a sandwich/ wrap platter for a 30th birthday party, ~16 people. What's the best place for something like this?",
      ago: 2 * HOUR,
      wants: { food: "sandwich or wrap platter", headcount: 16, place: "Lower Westchester", diets: [] },
      score: 0.62,
      status: "matched",
      matches: [
        {
          businessId: BAKERY_ID,
          score: 0.58,
          reasons: ["2 bagel platters feed 16", "posted in r/Westchester"],
          warnings: ["no sandwich or wrap platters on the menu", "no date or town in the post"],
          draft: draft(
            "d-real-wrap-platter",
            "Hi! Sunshine Bagels in Ardsley here. We don't do wraps, but 2 bagel platters (2 dozen bagels, 4 cream cheeses) feed 16 for $130, ready from 7am for pickup. If that works for the party, you can order and pay here:",
            [{ menuItemId: "bagel-platter-12", quantity: 2 }],
            13000,
            "drafted",
          ),
        },
      ],
    },
    {
      id: "req-real-large-event",
      source: "forum",
      url: "https://www.reddit.com/r/Westchester/comments/1wcj16x/catering_for_large_events/",
      text: "Where are you guys getting catering for large events. I'm expecting probably 30 kids and all of their adults!",
      ago: 5 * HOUR,
      wants: { food: "party food for 30 kids and their adults", headcount: 60, diets: [] },
      score: 0.55,
      status: "matched",
      matches: [
        {
          businessId: BAKERY_ID,
          score: 0.6,
          reasons: ["rainbow platters suit kids' parties", "posted in r/Westchester"],
          warnings: ["no date or town in the post", "headcount is a guess (30 kids plus adults)"],
          draft: draft(
            "d-real-large-event",
            "Hi! Sunshine Bagels in Ardsley here. For 30 kids and their grown-ups, 2 rainbow bagel party platters feed about 60 for $190, and kids love them. Ready from 7am for pickup. Tell us the date, or order and pay here:",
            [{ menuItemId: "rainbow-party-platter", quantity: 2 }],
            19000,
            "drafted",
          ),
        },
      ],
    },
    {
      id: "req-demo-sushi",
      source: "social_post",
      text: "Who can cater sushi for 20 next Saturday? Hartsdale/Scarsdale area",
      ago: 1 * HOUR,
      wants: { food: "sushi", headcount: 20, eventAt: nyTime(saturday, "18:00"), diets: [] },
      score: 0.8,
      status: "matched",
      matches: [
        {
          businessId: SUSHI_ID,
          score: 0.9,
          reasons: ["makes sushi", `free ${short(saturday)}`],
          draft: draft(
            "d-demo-sushi",
            `Hi! We can cater sushi for 20 on ${dayShort(saturday)}: a hand roll set for 20, $210. Order and pay here:`,
            [{ menuItemId: "hand-roll-set-20", quantity: 1 }],
            21000,
            "drafted",
          ),
        },
      ],
    },
  ];

  // The bakery's earlier matches: 6 replies sent (3 became orders) and 1 declined.
  const sentAt = (daysAgo: number) => iso(now - daysAgo * DAY + 30 * 60_000);
  const past: Spec[] = [
    {
      id: "req-office-40",
      source: "web",
      text: "New office opening in White Plains, looking for a caterer for a breakfast for 40.",
      ago: 6 * DAY,
      wants: { food: "breakfast", headcount: 40, eventAt: nyTime(addDays(today, 3), "08:30"), place: "White Plains", diets: [] },
      score: 0.9,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.9, reasons: ["makes breakfast catering", "4.8 mi away"], draft: draft("d-office-40", "Hi! Sunshine Bagels can do breakfast for 40: our brunch spread, $290. Order here:", [{ menuItemId: "brunch-spread-40", quantity: 1 }], 29000, "sent", sentAt(6)) }],
    },
    {
      id: "req-forum-cake",
      source: "forum",
      text: "Kid's birthday brunch for ~30 in Irvington, anyone do rainbow bagels?",
      ago: 8 * DAY,
      wants: { food: "rainbow bagels", headcount: 30, eventAt: nyTime(addDays(today, 5), "10:00"), place: "Irvington", diets: [] },
      score: 0.82,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.85, reasons: ["makes rainbow bagels", "3.1 mi away"], draft: draft("d-forum-cake", "Hi! Our rainbow bagel party platter serves 30, $95. Order here:", [{ menuItemId: "rainbow-party-platter", quantity: 1 }], 9500, "sent", sentAt(8)) }],
    },
    {
      id: "req-story-party",
      source: "social_story",
      text: "Birthday thing at the office this week, need bagels + coffee for like 30, anywhere near Ardsley?",
      ago: 11 * DAY,
      wants: { food: "bagels and coffee", headcount: 30, eventAt: nyTime(addDays(today, -2), "09:00"), place: "Ardsley", diets: [] },
      score: 0.84,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.88, reasons: ["makes bagel platters", "0.4 mi away"], draft: draft("d-story-party", "Hi! A rainbow bagel party platter for 30 plus a coffee traveler, $127. Order here:", [{ menuItemId: "rainbow-party-platter", quantity: 1 }, { menuItemId: "coffee-traveler", quantity: 1 }], 12700, "sent", sentAt(11)) }],
    },
    {
      id: "req-yelp-bookclub",
      source: "yelp",
      text: "Quote request: doughnuts for 15 at a book club in Hastings next week.",
      ago: 4 * DAY,
      wants: { food: "doughnuts", headcount: 15, eventAt: nyTime(addDays(today, 6), "14:00"), place: "Hastings-on-Hudson", diets: [] },
      score: 0.7,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.76, reasons: ["makes doughnuts", "2.4 mi away"], draft: draft("d-yelp-bookclub", "Hi! Two doughnut boxes (24 doughnuts) would cover 15 nicely, $96. Order here:", [{ menuItemId: "doughnut-box", quantity: 2 }], 9600, "sent", sentAt(4)) }],
    },
    {
      id: "req-direct-bagels",
      source: "direct",
      text: "Hi, could you do bagels for our teachers (12) one morning next week? Ardsley Middle School PTA",
      ago: 2 * DAY,
      wants: { food: "bagels", headcount: 12, eventAt: nyTime(addDays(today, 5), "07:30"), place: "Ardsley", diets: [] },
      score: 0.88,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.9, reasons: ["makes bagels", "0.8 mi away"], draft: draft("d-direct-bagels", "Hi! Our bagel platter for 12, $65, ready from 7am. Order here:", [{ menuItemId: "bagel-platter-12", quantity: 1 }], 6500, "sent", sentAt(2)) }],
    },
    {
      id: "req-post-openhouse",
      source: "social_post",
      text: "Hosting an open house for 25 in Dobbs Ferry next week, looking for coffee and something sweet, any recs?",
      ago: 5 * DAY,
      wants: { food: "coffee and doughnuts", headcount: 25, eventAt: nyTime(addDays(today, 4), "11:00"), place: "Dobbs Ferry", diets: [] },
      score: 0.72,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.8, reasons: ["makes doughnuts and coffee", "1.9 mi away"], draft: draft("d-post-openhouse", "Hi! Two doughnut boxes and three coffee travelers for 25, $192. Order here:", [{ menuItemId: "doughnut-box", quantity: 2 }, { menuItemId: "coffee-traveler", quantity: 3 }], 19200, "sent", sentAt(5)) }],
    },
    {
      id: "req-post-croissants",
      source: "social_post",
      text: "Need 200 bagels for a 5K tomorrow morning, who can do it??",
      ago: 9 * DAY,
      wants: { food: "bagels", headcount: 200, eventAt: iso(now - 8 * DAY), diets: [] },
      score: 0.6,
      status: "matched",
      matches: [{ businessId: BAKERY_ID, score: 0.4, reasons: ["makes bagels", "1.2 mi away"], warnings: ["less than 48 hours' notice"], draft: draft("d-post-croissants", "Hi! We'd need more notice for 200 bagels, but could do two doughnut boxes.", [{ menuItemId: "doughnut-box", quantity: 2 }], 9600, "declined", sentAt(9)) }],
    },
  ];

  // 31 more requests found this month that went to the sushi shop or to nobody on Proof.
  const others: [SourceKind, number, string, string, number, boolean][] = [
    // source, days ago, text, food, headcount, matched to the sushi shop
    ["social_story", 0.3, "Sushi for a birthday dinner for 12 next week? Hartsdale area", "sushi", 12, true],
    ["social_post", 1.2, "Who does dumplings for a office lunch of 30?", "dumplings", 30, false],
    ["web", 1.5, "Event listing: networking night for 80, catering needed", "finger food", 80, false],
    ["social_story", 1.7, "anyone know a good place for a sushi platter for 10 delivered to Scarsdale", "sushi", 10, true],
    ["yelp", 2.1, "Quote request: Indian food for 40, dinner next week", "indian", 40, false],
    ["social_post", 2.4, "Need pizza for 60 kids at a school event", "pizza", 60, false],
    ["social_story", 3.1, "Sushi night for the team (15 ppl) next week, recs?", "sushi", 15, true],
    ["direct", 3.4, "Can anyone do BBQ for 35 in Yonkers?", "bbq", 35, false],
    ["web", 3.8, "New coworking space opening, wants a lunch caterer for 100", "lunch", 100, false],
    ["social_post", 4.2, "Mediterranean platters for 25, White Plains, next week", "mediterranean", 25, false],
    ["forum", 4.6, "Who caters kosher lunch for 30 in New Rochelle?", "kosher lunch", 30, false],
    ["social_story", 4.9, "help, need a poke/sushi spread for 20 next week", "sushi", 20, true],
    ["yelp", 5.3, "Quote request: sandwich platters for 18", "sandwiches", 18, false],
    ["social_post", 5.8, "Ramen bar for a wedding after-party, 70 guests?", "ramen", 70, false],
    ["web", 6.1, "Conference for 150 needs a breakfast vendor in Tarrytown", "breakfast", 150, false],
    ["forum", 6.5, "Salad bar catering for 40, healthy office lunch", "salads", 40, false],
    ["social_story", 6.9, "veggie sushi for 10 next week? Ardsley-ish", "sushi", 10, true],
    ["social_post", 7.3, "Halal catering for 45 for an Eid party", "halal", 45, false],
    ["direct", 7.7, "Taco truck for a 30-person rooftop party?", "tacos", 30, false],
    ["forum", 8.1, "Thai food for 25 next week, Tarrytown", "thai", 25, false],
    ["social_post", 8.4, "Sushi catering for 30 for a product launch next week", "sushi", 30, true],
    ["web", 8.8, "Gallery opening for 60 needs passed appetizers", "appetizers", 60, false],
    ["social_story", 9.2, "anyone know who does dim sum for 20 delivered?", "dim sum", 20, false],
    ["yelp", 9.6, "Quote request: Caribbean food for 50", "caribbean", 50, false],
    ["forum", 10.1, "Japanese bento lunch for 15, Hartsdale office", "japanese", 15, true],
    ["social_post", 10.5, "Pasta catering for a 40-person rehearsal dinner", "italian", 40, false],
    ["social_story", 10.9, "sushi for a 25 person going away party? Scarsdale", "sushi", 25, true],
    ["web", 11.3, "Film screening for 90 needs snacks catering", "snacks", 90, false],
    ["direct", 11.7, "Poke bowls for 20 at a startup offsite", "poke", 20, false],
  ];
  const rest: Spec[] = others.map(([source, daysAgo, text, food, headcount, sushi], i) => {
    const eventAt = nyTime(addDays(nyDate(new Date(now - daysAgo * DAY)), 6), "12:00");
    const past = Date.parse(eventAt) < now;
    return {
      id: `req-${String(i + 1).padStart(2, "0")}-${food.replace(/\W+/g, "-")}`,
      source,
      text,
      ago: daysAgo * DAY,
      wants: { food, headcount, eventAt, diets: food.includes("vegan") ? ["vegan"] : [] },
      score: 0.5 + ((i * 7) % 40) / 100,
      // Nobody on Proof makes most of these, so they stay unmatched until their date passes.
      status: sushi ? "matched" : past ? "expired" : "found",
      matches: sushi ? [{ businessId: SUSHI_ID, score: 0.8, reasons: ["makes sushi", "within 3 mi"] }] : [],
    };
  });

  const requests = [...demo, ...past, ...rest].map((s) => toRequest(s, now));

  // The three paid orders: $290 + $95 + $127 = $512.
  const paid = (id: string, requestId: string, source: SourceKind, items: Order["items"], totalCents: number, daysAgo: number, fulfilment: Order["fulfilment"]): Order => {
    const request = requests.find((r) => r.id === requestId)!;
    const eventAt = request.wants.eventAt!;
    return {
      id,
      requestId,
      businessId: BAKERY_ID,
      items,
      totalCents,
      eventAt,
      fulfilment,
      whopPaymentId: `sandbox_pay_${id}`,
      status: Date.parse(eventAt) < now ? "done" : "paid",
      source,
      paidAt: iso(now - daysAgo * DAY + 3 * HOUR),
      sandbox: true,
    };
  };
  const orders: Order[] = [
    paid("ord-office-40", "req-office-40", "web", [{ menuItemId: "brunch-spread-40", quantity: 1 }], 29000, 6, "pickup"),
    paid("ord-forum-cake", "req-forum-cake", "forum", [{ menuItemId: "rainbow-party-platter", quantity: 1 }], 9500, 7, "pickup"),
    paid("ord-story-party", "req-story-party", "social_story", [{ menuItemId: "rainbow-party-platter", quantity: 1 }, { menuItemId: "coffee-traveler", quantity: 1 }], 12700, 10, "pickup"),
  ];

  const outcomes: Outcome[] = [
    ...orders.map((o) => ({ id: `out-${o.id}`, requestId: o.requestId, businessId: o.businessId, source: o.source, result: "paid" as const, totalCents: o.totalCents, at: o.paidAt!, sandbox: true })),
    { id: "out-post-croissants", requestId: "req-post-croissants", businessId: BAKERY_ID, source: "social_post", result: "declined", at: sentAt(9), sandbox: true },
  ];

  // What String would return for the sandbox search: the demo posts plus one that isn't a request.
  const posts: RawPost[] = [
    ...requests.filter((r) => r.id.startsWith("req-demo-")).map(({ source, url, postedAt, text }) => ({ source, url, postedAt, text })),
    { source: "social_post", url: "https://sandbox.proof.example/social_post/not-a-request", postedAt: iso(now - 2 * HOUR), text: "The rainbow bagels at Sunshine in Ardsley are unreal, 10/10" },
  ];

  return { businesses: businesses(today), requests, orders, outcomes, posts };
}

/** Writes the sandbox data if there are no businesses yet. Safe to call on every request. */
export async function ensureSeed(at = new Date()) {
  if ((await listItems("businesses")).length > 0) return false;
  await writeSeed(at);
  return true;
}

/** Wipes all four stores and writes fresh sandbox data, so relative times are right again. */
export async function resetSeed(at = new Date()) {
  await Promise.all((["businesses", "requests", "orders", "outcomes", "ads", "leads", "messages", "activity"] as const).map(clearStore));
  await writeSeed(at);
}

async function writeSeed(at: Date) {
  const seed = buildSeed(at);
  await Promise.all([
    ...seed.businesses.map((b) => putItem("businesses", b)),
    ...seed.requests.map((r) => putItem("requests", r)),
    ...seed.orders.map((o) => putItem("orders", o)),
    ...seed.outcomes.map((o) => putItem("outcomes", o)),
  ]);
}
