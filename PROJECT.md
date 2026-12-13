# Proof: project direction

Agreed on 2026-12-12, revised the same day. This is the idea we are building. Read it before changing the product.

## The idea in one line

Proof connects food businesses with people who want catering. String agents search the internet, including social media posts and stories, for people asking for catering. Proof matches each request to a business that can fill it and helps that business reply and win the order.

## Launch shop: Sunshine Bagels, Ardsley NY

We are building Proof first for one real shop: **Sunshine Bagels**, 717 Saw Mill River Rd, Ardsley, NY 10502 (Westchester). It is run by a teammate's friend's parents. Proof is the app a forward-deployed engineer builds for this shop, so it earns side income from catering with the owners only baking and handing orders over.

**What we know (public sources, checked 2026-12-12):**
- **Hours:** Mon–Sat 5:30am–4pm, Sun 6am–3pm.
- **What it sells:** bagels (Everything, Sesame and rainbow bagels named on its site), breakfast sandwiches, doughnuts, coffee and tea.
- **Ordering:** online through a HungerRush/Menufy widget, pickup only, paid by Google Pay or Venmo.
- **Ratings:** about 4.3/5 (283 reviews) on one listing site, 4.0 (124) on Yelp.
- **Not found:**
  - a catering or platter menu;
  - DoorDash, Uber Eats, Grubhub or ezCater listings;
  - gift cards or social links.
- **Nearby competitors that cater:** Long Island Bagel Cafe in Scarsdale is on ezCater ($50 minimum), and The Bagel Emporium in Hartsdale advertises catering.

**Why it fits:**
- **The gap:** there is no catering offer today, while neighbours already sell one.
- **The 5:30am opening:** trays can be ready before offices, schools and teams start.
- **The occasions are planned ahead:** office and school breakfasts, sports teams, kids' birthday brunches, shiva platters, Yom Kippur break-fast and open houses.
- **The area:** Ardsley, Dobbs Ferry, Hastings, Irvington, Elmsford, Hartsdale, Scarsdale, White Plains and Tarrytown. Much of the local asking happens in Facebook groups and on Nextdoor, which apps can't read; reachable sources are public posts, Reddit (r/Westchester, with Reddit's approval for commercial use), the web, direct requests from a catering page on the shop's site, and Yelp quotes.

**Placeholders until the owners confirm:**
- In the sandbox data (`netlify/lib/seed.mts`): the catering menu, prices, notice, minimum order and delivery radius.
- Every request and order in the sandbox is made up and labelled sandbox.

**Ask the owners:**
- Permission to use the shop's name, menu and photos in the app and the demo.
- Their real menu and prices, including any platters they already sell by phone.
- How many extra dozen they can make on a given morning, and the notice they need.
- Whether they want pickup only or nearby delivery.
- How they want to get paid.
- What catering people already call them about.

## Why

- **People ask for catering everywhere, not only on catering sites.** They post a story asking where to get sushi for a party, ask a neighbourhood forum who can do a birthday cake for 50, or ask friends to recommend a caterer for an office event. Nobody is collecting these requests, and most of them never reach the businesses that could fill them.
- **Small food businesses want catering orders but have no time to hunt for them.** Catering marketplaces take a large cut (ezCater: 15% + 2.99%). Searching social media by hand every day is not realistic for a shop owner.
- **Catering is planned ahead.** Most requests come about a week before the event. The buyer gives the business time to decide, so there is room to find the request, match it, quote and confirm. The edge is finding the request at all, then being among the first to answer.

## What Proof does

1. **Finds catering requests.** String agents search public posts across social media (including stories), forums and the open web for people asking for catering or food for an event.
2. **Understands each request:** food type, headcount, date, place, diet, budget, and how far ahead the event is.
3. **Matches the right business.** A sushi request goes to a sushi shop, a cake request to a bakery. Each business is checked against what it makes, where it is, its minimum order and notice, and whether it is free that day.
4. **Drafts the reply.** For each match, Proof drafts a short message with the business's offer, a price and an order or payment link. The owner approves it in the app before anything is sent (by text as a backup).
5. **Takes the order.** The buyer orders and pays through the link; the order goes onto the business's calendar and prep sheet.
6. **Advertises that the business caters** (first version built). String's agents decide what to post and when, from what people nearby are asking for, and Proof drafts posts for the business's own social accounts. The owner approves every post; at first they post it themselves. See `docs/feature-advertising.md`.
7. **Learns.** Every request found, reply sent and order won is saved, so the agents learn which sources, phrasings and kinds of business turn into orders.

## Who it serves

- **Businesses:** small food businesses of every kind (bakeries, sushi shops, boba shops, restaurants) that can take catering orders. Bakeries were the first focus; the matching works for any food.
- **Buyers:** anyone planning food for an event: office managers, party hosts, event planners, schools, clubs. They don't sign up; they ask wherever they already ask, and the right business answers.

## Finding requests with String

This is the core of Proof and the hard part. The value comes from reaching requests nobody else collects.

**Where to look:**

- **Social media:** posts and stories asking for catering or recommendations. Stories are the hardest to reach because they disappear after 24 hours and platforms don't open them to search; getting to them is the main problem String has to solve.
- **Forums and communities:** Reddit, neighbourhood groups and local forums where people ask "who can cater…".
- **The open web:** event listings, public requests for quotes, new offices and venues that will need food.
- **Leads:** event pages for hackathons, races, tournaments, school staff days and office openings. Nobody has asked yet, but the page says when, where, how many and who to email. See `docs/feature-leads.md`.

**How the agents work:**

1. **Search** on a schedule. Each agent can cover one source or one kind of request.
2. **Filter** out posts that aren't real requests (jokes, reviews, people asking about a place they already chose).
3. **Extract** the details and score how likely the post is to become an order.
4. **Match** the request to one or more businesses on Proof.
5. **Draft** the reply for the owner to approve.

**Rules:**

- **Public posts only.** Never private accounts, closed groups, or messages.
- **One reply per request, from the business.** No bulk messages, no repeat follow-ups, and no replies to people who didn't ask for food. Replies are clearly from the business.
- **The owner approves before anything is sent.**
- **Keep little data.** Store the request and the link to the post, not profiles of the people who posted.

## Other channels

Public posts are the main source. Proof can also bring in requests from places buyers already go:

| Channel | Access | Fees | What Proof automates |
|---|---|---|---|
| **Direct requests** (email, text, our order page) | Ours | Card fees only | Same draft-and-approve reply flow |
| **Yelp "Request a Quote"** | Free for catering businesses | Free | Draft quote and order link for each request |
| **Google Business Profile** | API needs an approved access request, a Google Cloud project and a website (about 14 days) | Free | Catering menu and availability posts |
| **ezCater** | Open to shops offering prepared drop-off catering | 15% + 2.99% card fee | No open API; alerts the owner on each order |
| **CaterCow, Sharebite (NYC office catering)** | By application | Not published | One-time setup |

Not first:
- **Delivery apps:** DoorDash and Uber Eats APIs are partner-only.
- **Too Good To Go:** has no API.

## Capacity (a later feature)

The earlier version of Proof forecast each day's sales (from register sales, weather, street events, subway changes and school closings) to work out how much spare oven room a bakery had. That is not the main idea now: catering is booked about a week ahead, so the owner decides whether they can take an order when it comes in. Capacity can come back later as a helper, such as warning the owner when a week is already full. The removed code stays in git history at commit 12928ca.

## Architecture

```
 Netlify scheduled function (hourly; more often for stories)
        │
        ▼
 String agents ── search social posts and stories, forums, the web
        │          filter, extract details, score
        ▼
 Blobs: requests/{id}  (status: found)
        │
        ▼
 Matching (code) ── cuisine, distance, notice, min order, blocked dates
        │            → ranked businesses with reasons
        ▼
 Drafting (String agent) ── reply from the business + suggested items and price
        │
        ▼
 Owner app: Requests ── push alert; approve / edit / decline   (Twilio text = backup)
        │ approve
        ▼
 Whop ── checkout link created for the order
        │
        ▼
 Reply sent with the link   (v1: owner posts it from the business account,
        │                     Proof copies it and opens the post)
        ▼
 Buyer pays on Whop ── webhook ──▶ Blobs: orders/{id} ──▶ Orders page, prep sheet
        │
        ▼
 Outcomes saved ──▶ String agents learn which sources and requests convert
```

**Data model:** `netlify/lib/model.mts` (types only, shared by the functions and the app): `Business`, `MenuItem`, `CateringRequest`, `Match`, `Draft`, `Order`. A request moves found → matched → drafted → approved → sent → paid → done, or leaves as skipped, declined or expired.

**Netlify functions (planned):**

| File | Kind | What it does |
|---|---|---|
| `netlify/functions/find-requests.mts` | Scheduled | Starts a search run for each source |
| `netlify/functions/search-background.mts` | Background (≤15 min) | Runs String agents for one source; saves new requests |
| `netlify/functions/match-background.mts` | Background | Matches new requests to businesses and drafts replies; alerts owners |
| `netlify/functions/requests.mts` | API | Lists a business's matched requests and drafts |
| `netlify/functions/decide.mts` | API | Approve, edit or decline a draft; on approve, creates the Whop checkout |
| `netlify/functions/business.mts` | API | Read and update the business profile and menu |
| `netlify/functions/orders.mts` | API | Lists orders |
| `netlify/functions/checkout.mts` | API | The public order page's data and Whop checkout for a draft |
| `netlify/functions/sources.mts` | API | Per-source stats: found, matched, won |
| `netlify/functions/whop-webhook.mts` | Webhook | Payment done → creates the order; refunds, disputes and balance invoices update it |
| `netlify/functions/auth.mts` | API | Sign in with Whop for owners (off until `WHOP_CLIENT_ID` is set) |
| `netlify/functions/sms.mts` | Webhook (backup) | Twilio: "YES" by text approves the latest draft |

**Shared code (`netlify/lib/`):** `model.mts` (types), `store.mts` (Blobs reads and writes, zod schemas), `seed.mts` (sandbox data), `string.mts` (String agent calls), `extract.mts` (post → request), `match.mts` (matching rules and ranking), `draft.mts` (reply drafts), `notify.mts` (owner alerts; Twilio backup texts), `whop.mts` (checkout links, webhook checks).

**Team split and build prompts:** see `BUILD_PLAN.md`.

**Blobs stores:** `businesses`, `requests`, `orders`, `outcomes`.

**App pages (`src/`):**

| Route | Page | Phone tab |
|---|---|---|
| `#/` | **Inbox** (home), four tabs: **Requests** (people asking, with drafted replies), **Leads** `#/leads` (events that will need food, with offer emails), **Posts** `#/promote` (posts for the shop's accounts, Facebook groups and r/Westchester, posted by the owner), **Messages** `#/messages` (Whop's chat element over the shop's buyer chats) | Yes |
| `#/orders` | **Orders:** paid and upcoming orders, calendar and prep sheet | Yes |
| `#/setup` | **Setup:** what the business makes, area, minimums, notice, blocked dates, Whop | Yes |
| `#/menu` | **Catering menu** | Desktop |
| `#/earnings` | **Earnings:** found → replied → won → revenue, by source | Desktop |

Matching rules live in code, so they are predictable and testable. String agents do the searching, reading and writing.

## Stack

The main stack is **String, Netlify and Whop**. Twilio is a backup.

| Part | What it does |
|---|---|
| **String** | Agents that search social media, forums and the web for catering requests, and match them to businesses |
| **Netlify** | Scheduled agent runs, background functions for longer agent work (up to 15 min), and Blobs for storage |
| **Netlify** (also) | Hosts the owner app and the public order pages; the app approves drafts and alerts owners with push notifications |
| **Whop** | Payment links and checkout for each approved reply; tells Netlify when an order is paid. It has no pickup tools and no stated food policy, so check it allows food; Square is the fallback for shops already on Square |
| **Twilio** (backup) | Text alerts and "YES" approvals by text, for owners who miss push notifications or prefer texting. Not needed for the first version |

## Built today

- The app shell: navigation for the pages above, light and dark themes, and a business switcher (no sign-in yet).
- The data model (`netlify/lib/model.mts`).
- **Phase 0 foundation** (see `docs/handoff/phase-0.md`): Blobs storage with zod schemas, sandbox seed data (two businesses, 41 requests, 3 orders) with `POST /api/seed` to reset it, every planned Netlify function and lib file as a working stub, the API client, a basic version of every page and the public order page (`#/o/<draftId>`), and tests. Approving a draft in the app creates a sandbox order link. Finding requests with String, real matching, Whop payments and alerts are not built yet.
- **Sandbox data retargeted to Sunshine Bagels** in Ardsley: real address and hours, a placeholder catering menu, Westchester demo requests (an Elmsford office breakfast, a Dobbs Ferry shiva, a school PTA breakfast), and a Hartsdale demo sushi shop as the second business. Same totals as before (41 found, 9 matched, 6 sent, 3 orders, $512). Re-seed with `POST /api/seed` to see it.
- **Track C, businesses and payments** (see `docs/handoff/track-c.md`): Setup in six steps, an editable catering menu, creating a business, the public order page (adjust the order, pickup or delivery, pay), sandbox pay that creates the order, Whop checkout and verified webhooks (Whop calls untested against a live account), and Orders with a four-week calendar and the bake sheet.
- **Track A, finding requests with String** (see `docs/handoff/track-a.md`): hourly searches of 10 NYC subreddits and Google (social posts and the web), a free keyword check, then String's schema extractor; requests saved once per URL; Sources with "Search now" and each run's result; Earnings with the funnel, revenue by week and estimated Whop fees. First live run found 2 real requests in 48 posts. String can't reach stories, so that source is off.
- **Requests shows the real post.** Each card links to the original post. Two sandbox requests are real public r/Westchester posts (word for word, real links), so matched is now 11. String can screenshot public posts (`captureShot` in `string.mts`, served at `/api/shot`); it drops captcha and login-wall pages. Reddit and Facebook groups block it, Threads works.
- **Track B, matching and approval** (see `docs/handoff/track-b.md`): matching rules in code (food, distance from a table of NYC and Westchester places, notice, blocked dates, budget against the minimum, diets as warnings), template replies with the order worked out from the menu, matching after every search, expiry of past events and day-old stories, and a waiting count on the Requests tab. Real finds only match real businesses.
- **Advertising, first version** (see `docs/handoff/advertising.md`): a Promote screen with weekly post drafts for the business's own accounts, chosen from the requests Proof found nearby, the season and what the shop already posted (read through String). The owner approves each post and posts it (Copy and open). Each business has its own order page (`#/b/<id>`), and orders from posts are counted on Promote and Earnings. Nothing posts automatically.
- **Leads** (see `docs/feature-leads.md`): events that will need food, such as hackathons, races, tournaments, school staff days and office openings. String finds their public pages daily, or the owner pastes a link. Proof reads the date, place, headcount and meals. String opens listing pages and reads each event on them. It looks for the organiser's email or phone on the event page, the organiser's profile and website, then the web. A contact is kept only if it's printed on a page about the event or organiser, and an email only if its domain accepts mail. Finds without one are dropped. Proof then checks the business can feed the event, and drafts an offer email with a quote from the menu. The owner approves it and sends it from their own email ("Open in email"). Example: eeg/hack, the hackathon we built this at.
- **More of Whop** (see `docs/handoff/whop-more.md`):
  - Sign in with Whop for owners. It's off until a Whop OAuth app is set up, and then each owner sees only their own business.
  - Refunds from Orders, with refunds and disputes tracked from Whop's webhooks.
  - Deposits on big orders, with the balance billed by a Whop invoice.
  - Push alerts in the Whop app for new requests, leads, paid orders and disputes.
  - Whop chat inside each order.
  - First-order promo codes in lead emails and posts, counted by channel on Earnings.
  - None of these Whop calls has been tried on a live account yet.
- **Sign in with Whop, for owners and buyers.** Owners sign in to see and run only their own businesses (and their Whop team's). Buyers sign in on the order page or at `#/me` ("Your orders"): every order they placed while signed in, or paid for with that Whop account, each opening its page and chat. Sign-in returns to the page it started from. Needs a Whop OAuth app and `WHOP_CLIENT_ID`, `WHOP_CLIENT_SECRET`, `SESSION_SECRET`; without them the site stays open as before.
- **Autopilot** (a bar at the top of the Inbox). One switch runs the lifecycle on the owner's standing approval, within an order limit they set: it approves replies that fit (menu items only, enough notice, no diet warnings, not a blocked date, under the limit), confirms paid orders in the buyer's chat, and answers routine buyer questions (pickup time, place, what's in the order, what's paid). Changes, cancellations, allergies and anything over the limit go to "Needs you" with an alert. It runs after matching, payments and buyer messages, and every 10 minutes. The bar shows its last action and what needs the owner. Live buyer messages in Whop's chat aren't seen by Proof yet, so only sandbox chats are answered automatically.
- **Text approvals (Twilio).** New requests are texted to the owner's phone from Setup with a three-digit code; the owner texts back YES 123, NO 123, SENT 123 or LIST. `/api/sms` checks Twilio's signature and answers only the owner's phone. The decision rules are shared with the app (`lib/decisions.mts`). Receiving needs `TWILIO_AUTH_TOKEN`; texting the owner first also needs `TWILIO_ACCOUNT_SID` and `TWILIO_FROM`.
- **Order texts for buyers.** A buyer can add their phone at checkout. They get one confirmation text with their private order-and-chat link, and a text when the shop messages them (at most one per 10 minutes; for live Whop chats the owner taps "Text them the chat link"). Order updates only; STOP is handled by Twilio. A buyer who texts the number back gets their order link.
- Installable on a phone.
- Live at https://proof-forcaster.netlify.app.

## Next to build

1. **Business profiles:** what each business makes, where it is, its catering menu, minimum order, notice and blocked dates.
2. **Request finder:** String agents that search public posts and save each catering request with its details.
3. **Matching:** rank businesses for each request.
4. **Draft and approve:** the reply draft, approval in the app with push alerts, and sending. Text approval through Twilio comes later as a backup.
5. **Order page:** a public page per business with the menu and a payment link.
6. **Dashboard:** requests found, replies sent, orders won and revenue, by source.
7. **Advertising:** posts for the business's own accounts, planned by String from local demand, approved by the owner (`docs/feature-advertising.md`).

## Open questions

- **Advertising:** do owners want Proof to prepare posts for them, which accounts do they use, and can a small app like Proof get Meta's publishing permissions? String can't post (its social integrations are read-only, checked 2026-12-12). See `docs/feature-advertising.md`.

Answers from web research on 2026-12-12 (Zach, with Claude). Nobody was contacted and nothing was signed up for. "Still open" means it needs a person to ask.

- **Whop:** food isn't on Whop's prohibited list or its restricted (prior-approval) list; alcohol is prohibited outright, so no drinks with alcohol on a catering menu ([docs](https://docs.whop.com/trust-and-safety/trust-safety-overview/what-is-not-allowed-on-whop), [policy](https://whop.com/prohibited-products-and-services/)). Whop supports physical products and direct-to-consumer sales with a checkout link and your own fulfilment ([DTC guide](https://docs.whop.com/supported-business-models/dtc-ecommerce)), so pickup and delivery are the business's job. Payouts go to the business's own Whop account after KYC; a business that fails KYC can't be paid ([terms](https://whop.com/terms/)). Whop's payment partners can still refuse any category. **Still open:** ask Whop support to confirm prepared food is fine; it's the cheapest way to rule out the Square fallback.
- **Reaching stories:** String's API has no route to Instagram, TikTok or Facebook stories, or keyword search of X/Instagram posts (docs checked 2026-12-12). **Still open:** ask String whether stories are planned, and its rate limits (we hit none in about 10 live runs).
- **Replying:** the owner posts the reply from the business's own account; Proof only copies it and opens the post. Subreddits restrict self-promotion: r/NYC bans it outright, and r/AskNYC's sidebar bans solicitations. So on Reddit, a reply that answers the person's question (a menu and a price) is the safest kind, and a direct message may be better than a public comment. Facebook groups set their own rules. **Still open:** check each target subreddit's sidebar, or ask its moderators, before replying as a business.
- **Volume:** from our own live runs (2026-12-12): one week of NYC posts had 2 real catering requests out of 48 posts String found. That's a floor, not a rate: only 10 subreddits and a few Google searches, no comments, no stories. **Still open:** ask real shops how they get catering orders today.
- **Pricing for businesses:** a fee per order won, a subscription, or both. Competitors for comparison: ezCater 15% plus 2.99% card fee per Marketplace order.
- **Fees:** CaterCow doesn't publish its rate (no sign-up fee or contract; it earns per order; the caterer delivers). Sharebite doesn't either, and its own pages conflict (a commission per order vs "waiving all commission fees").
- **Sponsor:** no hackathon sponsor called "Peri" turned up. The only company found is Peri, a New York workflow-automation startup with a seed round in June 2026 ([PitchBook](https://pitchbook.com/profiles/company/1421577-10)); it may not be the same one. **Still open:** check the event page or ask the organisers.

## Other channels (research, 2026-12-12)

Nothing signed up or accepted; the team agrees first.

- **Yelp Request a Quote:** needs a claimed Yelp business page with Yelp Messages turned on; the Request a Quote button appears after that (partners report 24–48 hours). Catering is one of the categories it launched with. Sunshine Bagels would need to claim its page. ([Thryv guide](https://learn.thryv.com/hc/en-us/articles/38448513268621-Enable-Yelp-Request-a-Quote-in-Thryv-to-Capture-More-Leads-From-Customers-Who-Are-Ready-to-Hire), [BuzzFeed News](https://www.buzzfeednews.com/article/carolineodonovan/now-you-can-get-price-quotes-for-home-services-inside-yelp))
- **Google Business Profile API:** one Basic Access form per company, for a Google Cloud project; Google says up to 2 weeks, developers report longer, and some are refused. Approval covers all eight Business Profile APIs. Not submitted. ([form](https://docs.google.com/forms/d/1XTQc-QEjsE7YrgstyJxbFDnwmhUhBFFvpNJBw3VzuuE/viewform), [FAQ](https://developers.google.com/my-business/content/faq))
- **ezCater:** free to list, no contract; 15% commission on Marketplace orders plus a 2.99% card fee, less for orders through ezOrdering on your own site. Needs a brick-and-mortar shop (no ghost kitchens), food made at that address, and 6+ months of online reviews. Sunshine Bagels qualifies on paper. ([requirements](https://catering.ezcater.com/help/whats-required-to-join-the-ezcater-marketplace), [fees](https://catering.ezcater.com/en/help/selling-fees))
- **CaterCow:** no sign-up fee or contract, paid per order (rate not published); caterers must deliver themselves, and keep the delivery fee. Sunshine Bagels is pickup-only today. ([caterers](https://catercow.com/get-more-catering-business))
- **Sharebite:** corporate meal-allowance orders from NYC companies; rate not published and its own pages disagree. ([restaurants](https://sharebite.com/how-it-works/restaurants))

## Sources

- Research report: `reports/Bakery ancillary revenue automation.md`, with notes in `research_notes/`.
- Channel checks (2026-12-12):
  - ezCater: [requirements](https://catering.ezcater.com/help/whats-required-to-join-the-ezcater-marketplace), [fees](https://catering.ezcater.com/en/help/selling-fees)
  - [CaterCow](https://catercow.com/get-more-catering-business)
  - [Sharebite](https://sharebite.com/how-it-works/restaurants)
  - [Google Business Profile API FAQ](https://developers.google.com/my-business/content/faq)
  - [Yelp Request a Quote](https://searchengineland.com/yelps-updated-request-a-quote-and-new-nearby-jobs-provide-lead-gen-for-smbs-339368)
