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
};

/** One business that could fill a request, with the reasons it matched. */
export type Match = {
  businessId: Id;
  score: number;
  reasons: string[]; // "makes sushi", "1.2 mi away", "free on Dec 19", ...
  draft?: Draft;
};

/** The reply Proof writes for a business. Nothing is sent until the owner approves. */
export type Draft = {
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
  status: "paid" | "ready" | "done" | "refunded";
  source: SourceKind;
};
