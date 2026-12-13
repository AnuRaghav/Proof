// Proof's data model, shared by the Netlify functions and the browser.
// Types only: it must not import server-only code. See PROJECT.md, "Architecture".
//
// A request moves through:
//   found -> matched -> drafted -> approved -> sent -> paid -> done
// and can leave as skipped (not a real request), declined (by the owner) or expired.

export type Id = string;
/** ISO 8601 date-time, e.g. "2026-12-19T18:00:00-05:00". */
export type When = string;

/** Where String found a request. */
export type SourceKind = "social_post" | "social_story" | "forum" | "web" | "yelp" | "direct";

/** A food business on Proof. Stored in Blobs under businesses/{id}. */
export type Business = {
  id: Id;
  name: string;
  /** What it makes, used for matching: "bakery", "sushi", "boba", ... */
  cuisines: string[];
  /** Neighbourhood centre and how far it will deliver. */
  location: { lat: number; lng: number; label: string };
  deliveryRadiusMiles: number;
  /** How far away an event String finds may be and still be shown as a lead (default 15 mi). Set on the Leads screen. */
  leadRadiusMiles?: number;
  menu: MenuItem[];
  minOrderCents: number;
  /** Shortest notice it accepts, in hours. Catering is usually booked about a week ahead. */
  minNoticeHours: number;
  /** Dates (YYYY-MM-DD) it can't take catering. */
  blockedDates: string[];
  /** Whop account that receives payment for its orders. */
  whopCompanyId?: string;
  /** Whop users who signed in with Whop and may run this business in Proof (its owner and team). */
  ownerWhopUserIds?: string[];
  /** Orders of at least `fromCents` pay `percent`% up front; the rest is billed later with a Whop invoice. */
  deposit?: { percent: number; fromCents: number };
  /** First-order discount codes, one per channel, made in Whop so its checkout applies them. */
  promoCodes?: PromoCode[];
  /** Owner's phone, for push alerts and the Twilio text backup. */
  ownerPhone?: string;
  /** The business's own public social accounts (handle or profile URL), where its ads go. */
  socials?: Partial<Record<AdPlatform, string>>;
  /** Autopilot: the owner's standing approval for the jobs switched on here, within maxOrderCents. Off when missing. */
  autopilot?: AutopilotSettings;
  sandbox: boolean;
};

/**
 * What Autopilot may do by itself. Turning it on is the owner's approval for these jobs, inside these limits;
 * anything outside them waits for the owner ("Needs you").
 */
export type AutopilotSettings = {
  on: boolean;
  /** Largest order (whole order value) it approves a reply for. */
  maxOrderCents: number;
  /** Approve drafted replies that fit the limits (the owner still pastes them where the person asked). */
  approveReplies: boolean;
  /** Send a paying buyer a confirmation in the order chat. */
  confirmOrders: boolean;
  /** Answer routine buyer questions from the order and the shop's details; hand anything else to the owner. */
  answerQuestions: boolean;
  /** When it was last turned on: it only confirms orders paid after this. */
  onSince?: When;
};

/** One thing Autopilot did or handed to the owner. Stored under activity/{id}. */
export type Activity = {
  id: Id;
  businessId: Id;
  at: When;
  kind: "approved" | "held" | "confirmed" | "answered" | "handed_off";
  /** What happened, for the owner: "Approved a $291 reply to an Elmsford office breakfast". */
  text: string;
  /** Where in the app to see it or act on it. */
  href?: string;
  /** Waits on the owner until resolved. */
  needsYou?: boolean;
  resolved?: boolean;
  sandbox?: boolean;
};

/** GET /api/autopilot?business= */
export type AutopilotView = {
  settings: AutopilotSettings;
  /** Where every catering job is right now (last 30 days for found and done). */
  lifecycle: { found: number; waiting: number; readyToPost: number; replied: number; paid: number; confirmed: number; done: number };
  needsYou: Activity[];
  activity: Activity[];
  lastRun?: When;
};

export type AutopilotDecision =
  | { businessId: Id; action: "settings"; settings: Omit<AutopilotSettings, "onSince"> }
  | { businessId: Id; action: "run" }
  | { businessId: Id; action: "resolve"; activityId: Id };

export type MenuItem = {
  id: Id;
  name: string;
  priceCents: number;
  serves: number;
  noticeHours: number;
  diets: string[]; // "vegetarian", "gluten-free", "kosher", ...
};

/** A catering request String found. Stored in Blobs under requests/{id}. */
export type CateringRequest = {
  id: Id;
  source: SourceKind;
  /** Link to the post or story, and when it was posted. Stories expire after 24 hours. */
  url: string;
  postedAt: When;
  foundAt: When;
  /** The words of the request as posted; no profile data about the poster. */
  text: string;
  /** Screenshot of the public post as String found it (/api/shot?request=…), so the owner can check it. */
  screenshotUrl?: string;
  wants: {
    food?: string;
    headcount?: number;
    eventAt?: When;
    place?: string;
    diets: string[];
    budgetCents?: number;
  };
  /** 0 to 1: how likely this post is to become an order. */
  score: number;
  status: "found" | "matched" | "skipped" | "expired";
  matches: Match[];
  /** Set when a buyer ordered from the business's own order page (#/b/<id>), not from a reply; adId if they came from an ad. */
  fromPage?: { adId?: Id };
  /** Made-up demo data; the app labels it "Sandbox". */
  sandbox?: boolean;
};

/** One business that could fill a request, with the reasons it matched. */
export type Match = {
  businessId: Id;
  score: number;
  reasons: string[]; // "makes sushi", "1.2 mi away", "free on Dec 19", ...
  /** What the business may not be able to meet: "no gluten-free cake on the menu". */
  warnings?: string[];
  draft?: Draft;
};

/** The reply Proof writes for a business. Nothing is sent until the owner approves. */
export type Draft = {
  /** Used in the public order page link, #/o/<id>. */
  id?: Id;
  message: string;
  items: { menuItemId: Id; quantity: number }[];
  totalCents: number;
  /** Whop checkout link, created when the owner approves. */
  paymentUrl?: string;
  status: "drafted" | "approved" | "sent" | "declined";
  approvedBy?: "app" | "text" | "autopilot";
  decidedAt?: When;
};

/** Where a first-order code is handed out, so an order that uses it shows which channel won it. */
export type PromoChannel = "leads" | "posts";

/** A first-order discount code. `whopId` (promo_…) is set once Whop has it; sandbox codes never reach Whop. */
export type PromoCode = { channel: PromoChannel; code: string; percentOff: number; whopId?: string };

/** The balance of a deposit order, billed with a Whop invoice once the owner says so. */
export type Balance = {
  cents: number;
  /** due: not billed yet. scheduled: Whop charges the saved card at chargeAt. sent: Whop emailed the invoice. */
  status: "due" | "scheduled" | "sent" | "paid" | "past_due" | "void";
  invoiceId?: string;
  /** When Whop charges the buyer's saved card. */
  chargeAt?: When;
  dueAt?: When;
  /** Whop's page where the buyer pays the invoice. */
  payUrl?: string;
  paidAt?: When;
  /** The Whop payment that paid it (pay_…), so it can be refunded. */
  paymentId?: string;
};

/** A dispute (chargeback) the buyer's bank opened, as Whop reports it. The owner answers it in Whop. */
export type Dispute = {
  id: string;
  status: string;
  reason?: string;
  amountCents: number;
  evidenceDueAt?: When;
  inquiry?: boolean;
};

/** A paid order. Created when Whop reports the payment. Stored under orders/{id}. */
export type Order = {
  id: Id;
  requestId: Id;
  businessId: Id;
  items: { menuItemId: Id; quantity: number }[];
  totalCents: number;
  eventAt: When;
  fulfilment: "pickup" | "delivery";
  whopPaymentId: string;
  /** The buyer's Whop user, so the owner can message them through Whop. Missing for sandbox orders. */
  whopUserId?: string;
  /** The Whop user who was signed in to Proof when ordering, so the order shows on their "Your orders". */
  buyerUserId?: string;
  /** The buyer's phone, if they asked for text updates at checkout (+1…). Only order updates go to it. */
  buyerPhone?: string;
  /** When Proof last texted the buyer, to keep texts to one per few minutes. */
  buyerTextedAt?: When;
  /** The buyer as a member of the business's Whop account (mber_…), and the card Whop saved (payt_…), for billing the balance. */
  whopMemberId?: string;
  whopPaymentMethodId?: string;
  status: "paid" | "ready" | "done" | "refunded";
  /** Set when the buyer paid a deposit: what they paid up front and the balance still to bill. totalCents stays the whole order. */
  deposit?: { cents: number; balance: Balance };
  /** Money returned to the buyer so far, from Whop's refund webhooks (or a sandbox refund). */
  refundedCents?: number;
  dispute?: Dispute;
  /** The first-order code the buyer used at checkout, and the channel it came from. */
  promo?: { code: string; channel: PromoChannel };
  source: SourceKind;
  /** When Whop reported the payment. */
  paidAt?: When;
  /** The ad the buyer came from, if any. */
  adId?: Id;
  sandbox?: boolean;
};

/** What became of one business's match, kept so the agents learn. Stored under outcomes/{id}. */
export type Outcome = {
  id: Id;
  requestId: Id;
  businessId: Id;
  source: SourceKind;
  result: "paid" | "declined" | "expired" | "no_reply";
  totalCents?: number;
  at: When;
  sandbox?: boolean;
};

/** A public post as String returns it, before extract.mts decides whether it is a catering request. */
export type RawPost = {
  source: SourceKind;
  url: string;
  postedAt: When;
  text: string;
};

// ---- API responses (shared by netlify/functions and src/lib/api.ts) ----

/** GET /api/business: every business, for the switcher. GET /api/business?id= returns one Business. */
export type BusinessList = { businesses: Pick<Business, "id" | "name" | "cuisines" | "sandbox">[] };

/** One request as one business sees it: the request, without other businesses' matches, and its own match. */
export type RequestForBusiness = { request: Omit<CateringRequest, "matches">; match: Match };

/** GET /api/requests?business= */
export type RequestsResponse = { requests: RequestForBusiness[] };

/** POST /api/decide body. "sent" is the owner confirming they posted the reply. */
export type Decision = {
  requestId: Id;
  businessId: Id;
  action: "approve" | "edit" | "decline" | "sent";
  /** New reply text, for "edit". */
  message?: string;
};

/** GET /api/orders?business= */
export type OrdersResponse = { orders: Order[] };

/** Counts for one source, or for all of them, over the last 30 days. */
export type SourceStats = {
  found: number;
  /** Requests matched to this business. */
  matched: number;
  /** Replies this business sent. */
  replied: number;
  /** Orders this business won, and their revenue. */
  won: number;
  revenueCents: number;
};

/** GET /api/sources?business= (Sources and Earnings). */
export type SourcesResponse = {
  windowDays: number;
  sources: ({
    kind: SourceKind;
    label: string;
    on: boolean;
    foundThisWeek: number;
    /** Where String looks for this source, or why it doesn't. */
    note?: string;
    /** The last search run for this source. */
    lastRun?: SearchRun;
  } & SourceStats)[];
  /** This business's paid orders by week (Monday start, New York), oldest first, over the window. */
  revenueByWeek?: { weekStart: string; orders: number; revenueCents: number }[];
  /** Whop's published card fee (2.7% + $0.30) applied to this business's orders; an estimate. */
  estimatedFeesCents?: number;
  /** Refunds this business gave over the window; revenue is already net of them. */
  refundedCents?: number;
  /** Orders won with each first-order code. */
  byCode?: { channel: PromoChannel; code: string; orders: number; revenueCents: number }[];
  total: SourceStats;
  /** Most recent finds across all businesses, newest first. matchedBusinesses are names. */
  recent: { request: Omit<CateringRequest, "matches">; matchedBusinesses: string[] }[];
  sandbox: boolean;
};

/** GET /api/checkout?draft= (the public order page). Only what a buyer may see. */
export type CheckoutView = {
  draftId: Id;
  business: Pick<Business, "id" | "name" | "location" | "deliveryRadiusMiles" | "minOrderCents" | "menu" | "sandbox" | "deposit">;
  request: { eventAt?: When; headcount?: number; place?: string };
  draft: Pick<Draft, "items" | "totalCents" | "status" | "paymentUrl">;
  sandbox: boolean;
  /** Set once this draft has been paid. */
  paid?: { orderId: Id; totalCents: number; fulfilment: Order["fulfilment"]; depositCents?: number; balanceCents?: number; promoCode?: string };
  /** False when the business hasn't connected Whop and isn't sandbox: the page can't take payment. */
  canPay?: boolean;
};

/** POST /api/checkout body: the buyer's order, with their edited quantities. */
export type CheckoutRequest = {
  draftId: Id;
  items: { menuItemId: Id; quantity: number }[];
  fulfilment: Order["fulfilment"];
  /** Sandbox only: pay straight away instead of going to Whop. */
  sandboxPay?: boolean;
  /** Sandbox only: a first-order code, as the buyer would type it at Whop's checkout. Live codes go in at Whop. */
  promoCode?: string;
  /** Optional: the buyer's phone for text updates about this order (the confirmation, and new messages). */
  buyerPhone?: string;
};

/** POST /api/checkout response: a Whop link to open, or (sandbox pay) the order it created. */
export type CheckoutStart = { url?: string; orderId?: Id; totalCents: number; sandbox: boolean; /** What the buyer pays now, when it is a deposit. */ dueNowCents?: number; /** Sandbox: the private chat key for the buyer's link. */ buyerKey?: string };

/** POST /api/orders body: the owner refunds a buyer or bills a deposit order's balance. Both need the owner's tap. */
export type OrderAction =
  | { businessId: Id; orderId: Id; action: "refund"; /** Leave out to refund what's left of the order. */ amountCents?: number }
  | { businessId: Id; orderId: Id; action: "bill_balance" };

/** GET /api/auth: who is signed in. `enabled` is false until Sign in with Whop is set up, and then the app stays open as before. */
export type Session = { enabled: boolean; user?: { id: string; name?: string; username?: string } };

/** GET /api/my-orders: a signed-in buyer's orders, newest event first. */
export type MyOrders = {
  orders: { id: Id; businessName: string; eventAt: When; items: { name: string; quantity: number }[]; totalCents: number; fulfilment: Order["fulfilment"]; status: Order["status"]; link: string | null; sandbox?: boolean }[];
};

/** One search run for one source (Blobs store "runs", key = source). */
export type SearchRun = {
  source: SourceKind;
  at: When;
  /** Posts String returned. */
  candidates: number;
  /** Posts already saved, or dropped before extraction (too old, no food words). */
  skipped: number;
  /** Posts String's extractor said aren't catering requests. */
  rejected: number;
  /** New requests saved. */
  saved: number;
  sandbox: boolean;
  error?: string;
  /** True from the start of a run until it finishes; `at` is when it started. */
  running?: boolean;
};

/** POST /api/message body: the owner's own message to a paying buyer, sent through Whop chat. */
/** POST /api/message: the owner's message to the buyer, or (nudge) just a text telling the buyer to check the chat. */
export type BuyerMessage = { businessId: Id; orderId: Id; text: string } | { businessId: Id; orderId: Id; nudge: true };

/**
 * A sandbox order's messages. Sandbox buyers aren't on Whop, so the owner's messages are kept here and sent to
 * nobody; live orders use Whop's own chat instead. Stored under messages/{orderId}.
 */
export type OrderThread = { id: Id; businessId: Id; messages: { from: "owner" | "buyer"; text: string; at: When }[]; sandbox: true };

/**
 * GET /api/buyer-chat?draft=&k=: the buyer's side of the chat about their paid order. `k` is the private key in the
 * link the buyer got after paying (the plain #/o/<draft> link can be public, e.g. in a Reddit reply).
 * Sandbox: the thread kept in Proof. Live: what Whop's chat element needs, signed in as the buyer.
 */
export type BuyerChatView =
  | { businessName: string; sandbox: true; messages: OrderThread["messages"] }
  | { businessName: string; sandbox: false; token: string; accountId: string; channelId: string }
  | { businessName: string; sandbox: false; unavailable: string };

/** POST /api/buyer-chat body: a sandbox buyer's reply. Live buyers write in Whop's chat. */
export type BuyerReply = { draftId: Id; k: string; text: string };

/** GET /api/orders?business=&order=: one order with what the owner needs to see on its page. */
export type OrderDetail = {
  order: Order;
  /** The request it came from: what the buyer asked for and where. Left out for orders from the business's own page. */
  request?: Pick<CateringRequest, "id" | "source" | "url" | "text" | "postedAt" | "wants" | "sandbox">;
  /** Sandbox orders only. */
  thread?: OrderThread;
  /** Sandbox orders only: the buyer's private order link (#/o/<draft>?k=…), so the demo can show both sides. */
  buyerLink?: string;
};

// ---- Advertising (docs/feature-advertising.md) ----

/** The business's own accounts an ad can go to. */
export type AdPlatform = "instagram" | "facebook" | "x" | "threads";

/** A post Proof drafts for the business's own account. Nothing is posted without the owner. Stored under ads/{id}. */
export type Ad = {
  id: Id;
  businessId: Id;
  platform: AdPlatform;
  /** Monday (YYYY-MM-DD, New York) of the week it's planned for. */
  weekOf: string;
  text: string;
  /** The menu items it offers. */
  items: { menuItemId: Id; quantity: number }[];
  /** Why Proof chose it, shown to the owner: "9 breakfast requests near you in the last 30 days". */
  why: string[];
  /** Where the buyer orders: the business's order page with this ad's id. */
  orderUrl: string;
  status: "drafted" | "approved" | "posted" | "skipped";
  createdAt: When;
  decidedAt?: When;
  postedAt?: When;
  /** Link to the post, if the owner gives it. */
  postUrl?: string;
  sandbox?: boolean;
};

/** GET /api/promote?business= */
export type AdsResponse = {
  ads: Ad[];
  /** The business's order page, for its bio or link-in-bio. */
  orderPageUrl: string;
  /** Results of posted ads over the last 30 days. */
  results: { posted: number; orders: number; revenueCents: number };
  sandbox: boolean;
};

/** POST /api/promote body. "plan" drafts this week's ads now instead of waiting for the weekly run. */
export type AdDecision =
  | { businessId: Id; action: "plan" }
  | { businessId: Id; adId: Id; action: "approve" | "skip" | "posted"; postUrl?: string }
  | { businessId: Id; adId: Id; action: "edit"; text: string };

/** GET /api/shop?business= : the business's own order page (#/b/<id>). Only what a buyer may see. */
export type ShopView = {
  business: Pick<Business, "id" | "name" | "location" | "deliveryRadiusMiles" | "minOrderCents" | "minNoticeHours" | "blockedDates" | "menu" | "sandbox">;
  /** The ad's suggested items, if the buyer came from an ad. */
  suggested?: { menuItemId: Id; quantity: number }[];
  sandbox: boolean;
};

/** POST /api/shop body: start an order from the business's page. Returns { draftId } for #/o/<draftId>. */
export type ShopOrder = {
  businessId: Id;
  adId?: Id;
  /** YYYY-MM-DD and HH:MM, New York. */
  eventDate: string;
  eventTime: string;
  headcount?: number;
  items: { menuItemId: Id; quantity: number }[];
};

// ---- Leads (docs/feature-leads.md) ----
// A lead is an upcoming event or place that will need food for a group (a hackathon, a race, a tournament,
// a school staff day, a new office), found on its public page. Nobody asked yet: Proof finds the organiser's
// public email and drafts an offer. Nothing is sent until the owner approves it and sends it from their own email.

export type LeadKind = "hackathon" | "conference" | "race" | "sports" | "school" | "office" | "community" | "other";

/** Stored in Blobs under leads/{id}. */
export type Lead = {
  id: Id;
  kind: LeadKind;
  name: string;
  /** The event's public page. */
  url: string;
  foundAt: When;
  /** "search": String found it; "link": the owner pasted the link. */
  foundBy: "search" | "link";
  startsAt?: When;
  endsAt?: When;
  /** Venue address or town, as the page says it. */
  place?: string;
  /** Expected attendees, as the page says it. */
  headcount?: number;
  /** Times the group eats, from the page's schedule: "Breakfast" on Sun Dec 13 at 9:00. */
  meals: { label: string; at?: When }[];
  organizer?: string;
  /** A public contact email, printed on a page about the event or its organiser. Never guessed. */
  contactEmail?: string;
  /** A public phone number, found and checked the same way. */
  contactPhone?: string;
  /** Where the contact details were found, so the owner can check them. */
  contactSource?: { url: string; how: "event page" | "organiser's page" | "organiser's website" | "web search"; checkedAt: When };
  /** One or two sentences about the event, from the page. */
  summary: string;
  /** 0 to 1: how likely this event is to buy food from a local business. */
  score: number;
  status: "found" | "matched" | "skipped" | "expired";
  matches: LeadMatch[];
  /** Made-up demo data; the app labels it "Sandbox". */
  sandbox?: boolean;
};

/** One business that could feed a lead, with the reasons, and the email Proof drafted for it. */
export type LeadMatch = {
  businessId: Id;
  score: number;
  reasons: string[];
  warnings?: string[];
  email?: LeadEmail;
};

/** The offer email. The owner approves it, then sends it from their own email ("Open in email"). */
export type LeadEmail = {
  to?: string;
  subject: string;
  body: string;
  /** The suggested order the email quotes, from the menu. */
  items: { menuItemId: Id; quantity: number }[];
  totalCents: number;
  status: "drafted" | "approved" | "sent" | "declined";
  decidedAt?: When;
  sentAt?: When;
  /** Set on approval when the email has an address: the Whop invoice link (or, sandbox, the order page) and its draft. */
  payUrl?: string;
  draftId?: Id;
};

/** One lead as one business sees it. */
export type LeadForBusiness = { lead: Omit<Lead, "matches">; match: LeadMatch };

/** GET /api/leads?business= */
export type LeadsResponse = {
  leads: LeadForBusiness[];
  /** The last lead search, for "Last searched …". */
  lastRun?: LeadRun;
  sandbox: boolean;
};

/** One lead search (Blobs store "runs", key "leads"). */
export type LeadRun = {
  at: When;
  /** Pages String returned. */
  candidates: number;
  /** Already saved or turned down before. */
  skipped: number;
  /** Pages that aren't an upcoming event that will need food. */
  rejected: number;
  /** Listing pages (many events on one page) opened to reach each event's own page. */
  listings?: number;
  /** Events turned down because no email or phone number could be found and checked. */
  noContact?: number;
  saved: number;
  sandbox: boolean;
  error?: string;
  running?: boolean;
  /** While it runs: String's agents, each a browser tab with a read-only live view (an hour at most). */
  agents?: LeadAgent[];
  /** Social posts and events found (read from Google's listing; the posts aren't opened). */
  social?: number;
  /** Pages not opened because this run had already opened them. */
  repeats?: number;
  /** What String did, newest last (the last 120 steps). */
  steps?: LeadStep[];
};

/** One String agent in a lead search: a String Browser tab that reads pages. */
export type LeadAgent = { n: number; watchUrl?: string; watchUntil?: When };

/** One step of a lead search, for the live log. `agent` is the agent's number when one agent did it. */
export type LeadStep = { at: When; text: string; url?: string; agent?: number };

/** POST /api/leads body. */
export type LeadDecision =
  | { action: "search" }
  | { action: "add"; businessId: Id; url: string }
  | { action: "approve" | "decline" | "sent" | "link"; businessId: Id; leadId: Id }
  | { action: "edit"; businessId: Id; leadId: Id; subject: string; body: string; to?: string }
  | { action: "radius"; businessId: Id; miles: number };

/** GET /api/whop-chat?business=: what the Messages tab needs to show Whop's chat element. */
export type BuyerChats =
  | { sandbox: true }
  | { sandbox: false; token: string; accountId: string; chats: { channelId: string; customerUserId?: string; lastMessageAt?: string; awaitingReply: boolean }[] };
