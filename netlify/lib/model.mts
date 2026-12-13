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
  menu: MenuItem[];
  minOrderCents: number;
  /** Shortest notice it accepts, in hours. Catering is usually booked about a week ahead. */
  minNoticeHours: number;
  /** Dates (YYYY-MM-DD) it can't take catering. */
  blockedDates: string[];
  /** Whop account that receives payment for its orders. */
  whopCompanyId?: string;
  /** Owner's phone, for push alerts and the Twilio text backup. */
  ownerPhone?: string;
  sandbox: boolean;
};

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
  approvedBy?: "app" | "text";
  decidedAt?: When;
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
  status: "paid" | "ready" | "done" | "refunded";
  source: SourceKind;
  /** When Whop reported the payment. */
  paidAt?: When;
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
  total: SourceStats;
  /** Most recent finds across all businesses, newest first. matchedBusinesses are names. */
  recent: { request: Omit<CateringRequest, "matches">; matchedBusinesses: string[] }[];
  sandbox: boolean;
};

/** GET /api/checkout?draft= (the public order page). Only what a buyer may see. */
export type CheckoutView = {
  draftId: Id;
  business: Pick<Business, "id" | "name" | "location" | "deliveryRadiusMiles" | "minOrderCents" | "menu" | "sandbox">;
  request: { eventAt?: When; headcount?: number; place?: string };
  draft: Pick<Draft, "items" | "totalCents" | "status" | "paymentUrl">;
  sandbox: boolean;
  /** Set once this draft has been paid. */
  paid?: { orderId: Id; totalCents: number; fulfilment: Order["fulfilment"] };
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
};

/** POST /api/checkout response: a Whop link to open, or (sandbox pay) the order it created. */
export type CheckoutStart = { url?: string; orderId?: Id; totalCents: number; sandbox: boolean };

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
export type BuyerMessage = { businessId: Id; orderId: Id; text: string };
