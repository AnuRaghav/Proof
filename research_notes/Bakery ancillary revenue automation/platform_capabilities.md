# Platform capabilities and limits for bakery side-revenue automation (String, Netlify, Whop, plus Square / Google / Meta)

Research date: 2026-12-12. Docs change often; every figure below was read from the cited page on this date unless marked otherwise. Third-party (often competitor) sources are labeled.

## String (usestring.ai): endpoints, pricing, rate limits, JS/anti-bot, terms

### Takeaway
String is a pay-per-success web access API (fetch, search, sitemap crawl, hosted browser, site integrations, email/LinkedIn enrichment, prompt-built scraping "Composer" pipelines). It renders JS automatically, solves captchas by default, and is cheap at bakery scale (cents per thousand fetches), which makes it a good fit for lead finding and event monitoring, not for payments or messaging.

### Cited Findings
- Base URL `https://request.usestring.ai/v1`; endpoints `POST /v1/fetch`, `POST /v1/search`; keyless calls get a daily allowance — [String docs index](https://docs.usestring.ai/llms.txt)
- Other endpoint families: sitemap jobs (`POST /sitemap`, approve, `GET /sitemap/{jobId}/urls`, `/markdown`), browser WebSocket `GET /wss`, browser contexts (`/contexts`), `GET /usage`, site integrations (`GET /v1/integrations`, `POST /v1/integrations/{site}/{action}`), enrichment (`POST /v1/lookup/email`, `/lookup/username`, `/lookup/linkedin`), String Browser sessions (`POST /v1/sessions`, `/v1/screenshot`, `/v1/pdf`, `/v1/content`), Composer builds and feeds (`/v1/builds`, `/v1/feeds/{feed}/data`) — [String docs index](https://docs.usestring.ai/llms.txt)
- Fetch options: Markdown / JSON / raw output; structured extraction with a JSON Schema (`jsonSchema`); `sessionId` to keep IP and cookies; country routing; captcha solving on by default; screenshots; browser actions, waits, iframes, XHR capture, custom headers — [String docs index](https://docs.usestring.ai/llms.txt)
- Homepage: "Direct integrations to 70+ sites", "stealth browser for agents", hosted MCP at `https://mcp.usestring.ai`, CLI `string fetch` / `string search`; scope is "any public site" — [usestring.ai](https://usestring.ai)
- JS rendering: "A request with only a `url` returns the rendered page when the page needs JavaScript; there is no field to set." `executeJS: true` forces browser rendering, supports only GET without headers, and bills at the browser-based rate; custom headers with `executeJS` return 400 — [JS rendering docs](https://docs.usestring.ai/fetch/javascript-rendering)
- Response example shows `statusCode`, `data`, `finalUrl`, `cookies` fields — [JS rendering docs](https://docs.usestring.ai/fetch/javascript-rendering). (The brief's known behavior, HTTP 200 from String even when the target fails so `statusCode` must be checked, is consistent with this envelope shape; the errors page was not read.)
- Anti-bot: String-published benchmark claims 99.8% success (499/500) across 100 bot-protected sites; a "Foil Research" stealth benchmark ranks it first at 87/100 (vendor-reported, not independently verified) — [usestring.ai](https://usestring.ai)
- Plans (monthly fee becomes usage credit, rolls over): Starter $19, Growth $99, Scale $499, Volume $999. New orgs get $1 (personal email) or $5 (other email) free credit, no card. No sandbox; tests bill. `402` when balance is exhausted — [String pricing](https://docs.usestring.ai/get-started/pricing)
- Per 1,000 requests (Starter → Volume): request-based standard proxy $0.25→$0.11; request-based premium $2.40→$0.45; browser-based standard $1.20→$0.50; browser-based premium $4.80→$2.20. Search $1.20→$0.45 per 1,000 (2x with `aiOverview`). `jsonSchema` extraction adds a dynamic fee. "A request is billed when String returns the destination's response"; failures generally not billed (exceptions: some 502s, blocked custom headers) — [String pricing](https://docs.usestring.ai/get-started/pricing)
- String Browser: $0.12/browser-hour (Starter), residential traffic $10/GiB, datacenter $2/GiB; paid captcha solves $2 or $10 per 1,000. Composer builds pause for approval past $15 — [String pricing](https://docs.usestring.ai/get-started/pricing)
- Rate limits: 15 req/s (Free/Starter), 30 (Growth), 60+ (Scale), 90+ (Volume); 10,000 concurrent fetches; keyless: 50 requests / 100 credits per UTC day per IP — [String pricing](https://docs.usestring.ai/get-started/pricing); [usestring.ai](https://usestring.ai)

### Inferences
- A nightly lead/event sweep for one bakery (say 500 fetches + 50 searches) costs well under $1/night even at Starter browser rates; the $19 Starter plan is effectively a year of credit at that scale.
- Fits: scraping office/coworking directories, café lists, Eventbrite/Luma/NYC event calendars, corporate gifting buyer pages; enrichment endpoints could find contact emails. Does not cover sending, payments or posting.
- Scraping sites with logins or ToS bans (LinkedIn, Instagram, Google Maps) is a legal/ToS risk for the bakery, independent of String's technical ability; prefer public directories and official APIs.

### Gaps
- No acceptable-use / terms of service page was found or read; restrictions on target sites (e.g. LinkedIn scraping via `/lookup/linkedin`) are unknown.
- Errors page (`/api-reference/errors`) not read, so the exact documented semantics of `statusCode` on target failure are unconfirmed from docs.
- How auto-detection decides to render JS (and therefore which rate is billed) is undocumented.

## Netlify: Functions, scheduled, background, Blobs, Forms, AI Gateway, pricing, agent-loop suitability

### Takeaway
Netlify can host Proof's nightly jobs on the free tier: scheduled functions (cron, UTC, 30 s cap) can kick off background functions (15 min cap, auto-retry) that do the actual agent loop, with Blobs as cheap key-value state. Any agent loop longer than 15 minutes must be chunked across invocations.

### Cited Findings
- Scheduled functions: "30 second execution limit"; cron in UTC (supports `@hourly`, `@daily`, etc., not `@reboot`/`@annually`); no payloads (body only has `next_run`); only run on published deploys; cannot be invoked by URL; no streaming; "available on all pricing plans" — [Netlify scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/)
- Background functions: "run for up to 15 minutes"; caller gets an immediate empty `202`; retry after 1 min then after 2 more min on error; enabled with `config.background = true`; available on Free, Personal, Pro, Enterprise — [Netlify background functions](https://docs.netlify.com/build/functions/background-functions/)
- Blobs: object up to 5 GB, metadata 2 KB, keys up to 600 bytes, store names up to 64 bytes; eventual consistency by default (updates propagate within 60 s), opt-in `consistency: "strong"`; site-wide stores default to `us-east-2`; not usable from Go functions — [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
- Pricing (credit-based): Free $0 / 300 credits; Personal $9/mo / 1,000; Pro $20/mo (unlimited members) / 3,000; Enterprise custom. Compute 10 credits per GB-hour; web requests 2 credits per 10k; Blobs included on Free; AI inference "varies based on AI model" — [Netlify pricing](https://www.netlify.com/pricing/)
- Netlify Unwrapped hackathon, Dec 1–14, 2026: week 1 features Netlify Server and Agent Runners, week 2 AI Gateway and Database; submissions close Dec 14, 11:59pm PT — [Netlify Unwrapped](https://netlify.com/unwrapped) (via search summary)

### Inferences
- Pattern for Proof: `schedule: "0 2 * * *"` scheduled function → `fetch` own background function → background function runs String calls + LLM calls, writes results to Blobs, sends texts/emails. The 30 s limit is only on the trigger.
- Background functions return nothing to the caller, so results must land in Blobs/DB or a webhook; retries mean the job must be idempotent (e.g. key Blobs by date).
- Use strong consistency on any store read right after a write in the same run (e.g. dedupe of leads already contacted).
- At bakery scale, compute cost is negligible; the 300 free credits likely suffice (unverified, depends on AI Gateway spend).

### Gaps
- Synchronous function default timeout, memory and payload limits were not confirmed on the docs pages read (the fetch tool's background knowledge suggested ~10 s sync timeout, 1024 MB, 6 MB payload; treat as unverified).
- Netlify Forms limits/pricing under the credit plans and AI Gateway specifics (supported providers, per-model pricing) were not read.
- "Agent Runners" (named in the Unwrapped page) was not researched; it may be a newer, better fit for long agent loops than background functions.

## Whop: what merchants can sell, fees, payouts, API/webhooks, fit for a local bakery

### Takeaway
Whop is a general checkout + membership platform (one-time, recurring, free plans; communities, courses, events, physical products) with an API that can create priced checkout links programmatically and a `payment.succeeded` webhook. Nothing found prohibits baked goods, but it has no pickup/fulfillment tooling, food-specific policy, or POS integration, so it suits digital or semi-digital bakery offers (classes, subscription "bread club" memberships, preorder deposits) better than day-to-day pickup orders.

### Cited Findings
- Checkout: create a variant via API (`client.variants.create(...)`, e.g. `initial_price: 10.0`, `plan_type: "one_time"`); response includes `purchase_url` for a Whop-hosted checkout. Pricing can be free, one-time or recurring. Products appear to be set up in the dashboard (`product_id` from Dashboard > Products). Fulfill from the `payment.succeeded` webhook; `metadata` passes through to match your order; return URL gets `status=succeeded|failed|canceled` — [Whop accept payments guide](https://docs.whop.com/developer/guides/accept-payments.md)
- OpenAPI spec and sandbox exist — [Whop docs](https://docs.whop.com); [OpenAPI](https://api.whop.com/api/v1/openapi.json); [sandbox guide](https://docs.whop.com/developer/guides/sandbox.md)
- Whop setup guides cover "paid communities, courses, coaching, newsletters, software, events and physical products"; physical-products page advertises a Shopify fulfillment connection, but public docs don't confirm variants/shipping/refunds map automatically — [AdsX guide, third party](https://www.adsx.com/blog/how-to-sell-physical-products-on-whop)
- Fees as reported by a third party who checked whop.com/network/pricing on 2026-11-20: 2.7% + $0.30 per successful US card transaction, no monthly fee, no platform fee listed (older reviews cite 3%); +1.5% non-US cards, +1% FX; payouts next-day ACH $2.50, instant 4% + $2.50, wire $23, Venmo 5% + $2.50, crypto 5% + $1, $10 minimum balance; $15 per chargeback, $29 per early dispute alert; BNPL 15% (20% ClarityPay no-interest) — [Checkout Page blog](https://checkoutpage.com/blog/whop-fees). The iOS SDK page also states 2.7% + $0.30 — [Whop accept payments guide](https://docs.whop.com/developer/guides/accept-payments.md). Competitor Dodo Payments argues the all-in cost approaches ~7% — [Dodo Payments, competitor](https://dodopayments.com/blogs/whop-fees-explained)
- Prohibited: alcohol, tobacco, vapes, nicotine; unapproved supplements with health claims; fireworks; ticket reselling via bots; unregistered financial services incl. "payment facilitation for other merchants". Some categories allowed after prior approval. Whop or its financial partners "may, in their sole discretion, prohibit any business category". If Whop can't verify what's sold it "pauses payouts and requests proof". Food/baked goods not mentioned — [Whop: what is not allowed](https://docs.whop.com/trust-and-safety/trust-safety-overview/what-is-not-allowed-on-whop.md); [Whop prohibited products policy](https://whop.com/prohibited-products-and-services/)

### Inferences
- Good fits: paid baking classes (events), monthly "bread/pastry club" subscription (recurring plan; pickup handled outside Whop), corporate-gifting preorder links generated per lead by an agent (variant + `purchase_url` + `metadata` = lead id), deposits for catering.
- Poor fits: daily pickup orders (no POS, no pickup window/fulfillment states), gift cards redeemable in-store (no stored-value product; and stored value may brush against "unregistered financial services"), anything with wine/alcohol.
- Payout pause risk for physical/food sellers is real since Whop "pauses payouts and requests proof"; a bakery should expect to document its business.
- Fees (2.7% + $0.30) are close to Square/Stripe online rates; the per-payout $2.50 matters for low-volume shops.

### Gaps
- Official Whop pricing/fees page could not be fetched (whop.com/fees returned 404); fee figures are third-party, dated 2026-11-20.
- Whether products (not just variants/plans) can be created via the current API was not confirmed; OpenAPI spec not read.
- Full webhook event list (membership renewals, cancellations, refunds) not read.
- No explicit Whop statement on food, perishables, local pickup, or gift cards.

## Other APIs a bakery automation needs (Square, Google Business Profile, Instagram, ezCater/DoorDash)

### Takeaway
Square covers the in-store-native pieces (pickup orders, gift cards, subscriptions) that Whop lacks and is open to any seller's developer account; Google Business Profile posts and Instagram publishing are available to small businesses but gated by OAuth/app review. ezCater and DoorDash partner APIs were not verified.

### Cited Findings
- Square Orders API: supports PICKUP, SHIPMENT, DELIVERY, in-store fulfillments; pickup states Open → Ready → Complete; only `pickup_at` and `recipient.display_name` required; one fulfillment per API order; fulfillment orders appear in Dashboard only after charge and need `delay_capture=true`; no extra fee with Square payments, 1% if paid with another processor — [Square fulfillments docs](https://developer.squareup.com/docs/orders-api/fulfillments)
- Square Gift Cards API: create, activate, redeem, check balance, link to customers; GA in US, CA, UK, IE, AU, JP, FR, ES; pricing varies digital vs physical — [Square Gift Cards API announcement](https://developer.squareup.com/blog/introducing-gift-cards-api/); [reference](https://developer.squareup.com/reference/square/gift-cards-api)
- Square Subscriptions API: GA in US, CA, UK, IE, AU, JP; plans created via Catalog API plan variations; create/retrieve/update subscriptions — [Square Subscriptions GA](https://developer.squareup.com/blog/subscriptions-api-is-generally-available/); [overview](https://developer.squareup.com/docs/subscriptions/overview)
- Google Business Profile posts: `POST https://mybusiness.googleapis.com/v4/{parent=accounts/*/locations/*}/localPosts`; topic types STANDARD, EVENT, OFFER, ALERT; states LIVE/PROCESSING/REJECTED — [Google localPosts.create](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create). Third party: posts still on v4 in 2026, media must be a public URL, product posts not creatable via API, access requires a Google Cloud project plus an approved API access request, no sandbox — [Upload-Post guide, third party](https://www.upload-post.com/google-business-profile-api/)
- Instagram publishing: 50 API-published posts per rolling 24 h (carousel = 1), check via `GET /<IG_ID>/content_publishing_limit`; 400 containers per 24 h — [Meta content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/); [publishing limit reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit). Older figures (25, 100) exist in older docs/third parties.

### Inferences
- Recommended split: Square for pickup preorders, gift cards and in-store subscriptions (if the shop already uses Square POS); Whop only for classes/clubs/online-only offers; String for leads/events; Netlify to run it.
- GBP EVENT/OFFER posts suit "tomorrow's special" or "class this Saturday" automation; the API access request is the main hurdle for a small shop (likely days-to-weeks, unverified).
- Instagram requires a Business/Creator account linked to the app and Meta app review for production; 50/day is far above bakery needs.

### Gaps
- ezCater and DoorDash (Drive / marketplace) partner API access for small merchants was not researched; my unverified understanding is that both are partner/application-gated rather than self-serve.
- Square Catalog API details, rate limits and current GA regions not re-verified (launch posts are years old).
- Meta app review and Instagram account-type requirements not read in this session.

## Hackathon with String, Peri, Netlify, Whop sponsors (2026) and what Peri is

### Takeaway
No public page was found listing String, Peri, Netlify and Whop together as 2026 hackathon sponsors, and "Peri" could not be identified as a company. The closest Netlify event is Netlify Unwrapped (Dec 1–14, 2026).

### Cited Findings
- Netlify Unwrapped: two-week online holiday hackathon, Dec 1–14, 2026, four themes, featuring Agent Runners, Netlify Server, AI Gateway and Database; open to 18+ with a Netlify account — [Netlify Unwrapped](https://www.netlify.com/unwrapped/)
- Netlify headlined the TAG AI Hackathon in Amsterdam (25 March 2026) with Charlie Labs and Qoder; no String/Whop/Peri listed — [Luma](https://luma.com/hng42z3j); [TAG](https://www.tag.space/events/tag-ai-netlify)
- NYC events in the period include The AI Summit New York Hackathon (Dec 9–10, 2026) and DeveloperWeek NY (May 25–Jun 10, 2026); none mention these sponsors — [AI Summit NY](https://newyork.theaisummit.com/hackathon/); [DeveloperWeek NY](https://www.developerweek.com/newyork/?p=147)
- A GitHub hackathon project named "Peri" (people-centric gifts/tasks app with Venmo links) surfaced, but nothing ties it to a sponsor company — (search summary; URL not captured, low confidence)

### Inferences
- The event is probably a private or recently posted Luma/partiful page not indexed by search; the user likely has the event page and should check it directly for Peri's description.

### Gaps
- Identity of "Peri" unknown; sponsor list unconfirmed.
