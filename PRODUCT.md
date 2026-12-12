# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Businesses:** owners of small NYC food businesses of any kind (bakeries, sushi shops, boba shops, restaurants) that take catering orders. They check new requests on their phone a few times a day and approve replies with a tap in the app (by text as a backup). The web dashboard is for setup and for looking back.
- **Buyers:** people planning food for an event (office managers, party hosts, event planners). They never sign up; they ask wherever they already ask, and receive a reply with an order link.

Near-term audience: hackathon judges watching a live demo. Where each request came from, and why it matched a business, has to be clear.

## Product Purpose
Proof connects food businesses with people who want catering. String agents search the internet, including social media posts and stories, forums and the open web, for people asking for catering. Proof works out what each person wants, matches the request to a business that can fill it, and drafts a reply with an offer and an order link. The owner approves before anything is sent. Catering is usually booked about a week ahead, so there is time to find, match, quote and confirm. Success is catering orders won from requests the business would never have seen. See PROJECT.md for the full direction.

## Positioning
Catering marketplaces such as ezCater wait for buyers to come to them and take a large cut. Proof goes to where people actually ask for food, including posts and stories nobody else collects, and brings those requests to the right business. The moat is reaching those requests (String's agents) and a growing record of which requests turn into orders for which businesses.

## Operating Context
Owner on a phone between service, approving replies with a tap in the app, alerted by push notifications; text through Twilio is a backup. String agents run on a schedule through the day.

## Capabilities and Constraints
- Live today: only the app shell (navigation, light and dark themes, empty pages). The earlier forecast, String signals, sandbox register and Twilio text reply were removed and stay in git history.
- To build: business profiles, the String request finder, matching, the draft-and-approve reply flow, a public order page and a dashboard of requests and orders.
- Stories and other short-lived posts are hard to reach; reaching them is the main problem String solves.
- Spare-capacity forecasting is a possible later feature, not the core.
- Terminology: "Requests" for catering requests found; "Prep sheet" for a business's orders ("Bake sheet" for bakeries).

## Brand Commitments
Name Proof. Rising-dough logo and Brownstone Morning palette in `design/`.

## Evidence on Hand
No real requests found or orders won yet. Demo data must always be labelled as sandbox. No testimonials, match rates or revenue figures exist; do not invent them.

## Product Principles
- Every number shows where it came from.
- Real data or clearly labelled sandbox data, never unlabelled samples.
- Every request shows where it was found and why it matched.
- The owner approves before anything is sent.
- The answer first, detail after.

## Accessibility & Inclusion
WCAG AA contrast, 44px tap targets, reduced-motion support.
