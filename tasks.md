# Tasks

Demo: **Sunday 13 December, 8:00am**. Drawn from `BUILD_PLAN.md`, `PROJECT.md` and `PRODUCT.md`. Each phase and track has a ready-to-paste Claude Code prompt in `BUILD_PLAN.md`.

**Owners (proposed split, change freely):**
- **Anu:** Phase 0 foundation, then Track A, finding requests with String (`netlify/`). Anu wrote the code so far and used String before.
- **Zach:** Track C, businesses and payments: Setup, catering menu, public order page, Whop checkout and Orders.
- **Evan:** Track B, matching and approval: matching rules, reply drafts and the Requests home screen. Also open questions and the demo script.

Rules that apply to every task (from `PRODUCT.md` and `CLAUDE.md`):
- Every request shows where it was found and why it matched.
- Nothing is sent to a buyer without the owner's approval.
- Sandbox data is always labelled sandbox.
- No invented match rates, revenue or testimonials.
- 44px tap targets, WCAG AA contrast.

**How we work:**
- Own only your track's files (the "Who owns what" table in `BUILD_PLAN.md`).
- Shared files (`model.mts`, `store.mts`, `seed.mts`, `src/lib/api.ts`, `App.tsx`) may only gain additions.
- End every session with a handoff note in `docs/handoff/<track>.md` and update `PROJECT.md` → "Built today".

---

## 0. Foundation — Zach (first; everyone waits on this)

Prompt "Phase 0" in `BUILD_PLAN.md`. Done on `main` directly (no branch); see `docs/handoff/phase-0.md`.

- [x] Add back `@netlify/blobs`, `@netlify/functions`, `zod` and a `test` script.
- [x] `netlify/lib/store.mts`: Blobs helpers and zod schemas for the model.
- [x] `netlify/lib/seed.mts`: sandbox data from the design brief (Union Square demo bakery, a sushi shop, the three demo requests, past orders).
- [x] Every function and lib file from the ownership table, as a working stub with its final signature and sandbox behaviour.
- [x] `src/lib/api.ts` client; a basic version of every page; public order page at `#/o/<draftId>`.
- [x] One passing example test per track.
- [x] `docs/handoff/phase-0.md`, on `main`.
- [ ] Tell the team it's on `main`.
- [ ] **Zach and Evan, while waiting:** read `PROJECT.md`, the design brief and `BUILD_PLAN.md`, and start the research in sections 4 and 5.

## 1. Finding requests with String (Track A) — Anu

Prompt "Track A" in `BUILD_PLAN.md`. Built by Zach on `main`; see `docs/handoff/track-a.md`. Tested live with String on 2026-12-12.

- [x] `string.mts`: search social posts, forums (Reddit NYC first) and the web through String (`STRING_API_KEY`). Public content only. **Stories: String can't reach them**, so that source is off.
- [x] `extract.mts`: drop non-requests; pull out food, headcount, date, place, diets, budget; score 0–1; dedupe by URL. Store post text and link only, no profile data.
- [x] `find-requests.mts` (scheduled; stories most often) and `search-background.mts`: save new requests as "found".
- [x] `sources.mts` with **Sources** and **Earnings** pages: source cards, recent finds, the found → matched → replied → paid funnel.
- [x] Tests in `test/extract.test.mts`.
- [ ] **Evan:** agree on the request fields matching needs before extraction is finalised.

- [x] Run a real search with `STRING_API_KEY` set (Sources → Search now) and check what String returns.
- [ ] Add `STRING_API_KEY` to Netlify's environment variables for the live site.

## 2. Matching and approval (Track B) — Evan

Built by Zach on `main`; see `docs/handoff/track-b.md`. Replies are templates in code; alerts are in the app only.

- [x] `match.mts`: hard checks in code (makes that food, delivery radius, notice, blocked dates, minimum order), ranking, reasons and warnings.
- [x] `draft.mts`: a short reply from the business; items, quantities and price come from code.
- [x] `match-background.mts`: match "found" requests, save drafts, alert the owner.
- [x] `requests.mts` and `decide.mts`: approve / edit / decline. On approve, call `createCheckout` (Zach's `whop.mts`; the stub works until it's done).
- [x] **Requests** home screen: source, story countdown, why it matched, warnings, draft, Approve / Edit / Decline, then "Copy reply and open post".
- [x] In-app alert count on the Requests tab. (Twilio texts: not built; the team chose in-app only.)
- [x] Tests in `test/match.test.mts`, including the three demo requests.

## 3. Businesses and payments (Track C) — Zach

Prompt "Track C" in `BUILD_PLAN.md`. Done on `main` directly; see `docs/handoff/track-c.md`.

- [x] `business.mts` with the **Setup** and **Catering menu** pages: what it makes, location and radius, menu, minimum order, notice, blocked dates, connect Whop.
- [x] `whop.mts`: `createCheckout` and webhook signature check; sandbox link when there is no key.
- [x] `checkout.mts` and the **public order page**: suggested order filled in, editable, pickup or delivery, pay. A "Pay (sandbox)" button for the demo.
- [x] `whop-webhook.mts`: on payment, create the order and mark the request paid.
- [x] `orders.mts` and the **Orders** page: upcoming orders, calendar, prep sheet ("Bake sheet" for bakeries).
- [x] Tests in `test/whop.test.mts`.
- [ ] **Evan:** tell Zach the Whop answer (section 4) before the real payment step is used. Docs don't say whether food/catering is allowed; ask Whop support.

## 4. Open questions — Evan

- [x] **Whop:** does it allow food sales and pickup, and how do payouts reach a business? If not, the fallback is Square.
- [x] **String:** what it can reach for stories and other short-lived posts, and its rate limits. Tell Anu.
- [x] **Replying:** how a reply reaches the poster on each platform (public reply, DM, or the owner sends it).
- [ ] **Volume:** how many real catering requests turn up in public NYC posts in a week. Ask real shops how they find catering orders.
- [x] **Sponsor:** who "Peri" is and whether the demo should use it.
- [x] Write answers back into `PROJECT.md` → "Open questions". (Researched 2026-12-12; each answer says what still needs a person to ask: Whop support, String, subreddit mods, the organisers.)

## 5. Other channels — Evan (after the demo)

- [x] **Yelp Request a Quote:** what a catering business needs to sign up.
- [ ] **Google Business Profile:** submit the API access request (about 14 days). Researched (see `PROJECT.md` → "Other channels"); not submitted: it needs a person and a Google Cloud project.
- [x] **ezCater, CaterCow, Sharebite:** requirements, fees, minimums and notice.
- [ ] Do not sign up a real shop or accept any terms without the team agreeing first.

## 6. Integration and demo prep — Evan (with everyone)

Prompt "Phase 2" in `BUILD_PLAN.md`, once all three tracks are merged.

- [ ] Run the whole flow:
  1. String finds a request (a story asking for breakfast catering for 30 next Friday).
  2. It matches the demo bakery, with reasons.
  3. The owner approves the draft.
  4. The checkout link opens the order page.
  5. Payment (sandbox) goes through.
  6. The order shows on Orders, Sources and Earnings.
- [x] Demo script in `docs/demo.md`, with a re-seed step between runs.
- [x] Short pitch (in `docs/demo.md`): people ask for catering everywhere, and nobody collects those requests. Proof finds them, including stories, and brings them to the right business. No "first marketplace" claims.
- [ ] **Anu:** run a search on the published deploy before 8am so real finds are on screen; check `STRING_API_KEY` is set in Netlify.
- [ ] **Zach:** check the app on a phone in light and dark mode.
- [ ] **Everyone:** full run-through on https://proof-forcaster.netlify.app before the demo.

## 7. Advertising that a business caters — Zach (new step)

Plan and prompt in `docs/feature-advertising.md`; first version built on `main`, see `docs/handoff/advertising.md`. String plans and checks; the owner approves every post. String can't post to social media (its social integrations are read-only), so the first version is "Copy and open", like replies.

- [ ] Ask Sunshine Bagels: do they want ads, which accounts do they use (Instagram, Facebook, X, Threads), and do they have catering photos?
- [x] Model additions: `Ad`, `Order.adId`, `Business.socials`.
- [x] `promote.mts`: plan up to 2 posts a week per business from the requests Proof found nearby, open dates and seasons; template wording; items and prices from the menu.
- [x] `string.mts`: read the business's own public posts so ads don't repeat.
- [x] `promote-plan.mts` (weekly) and `promote.mts` (approve / edit / skip / posted).
- [x] A standing order page per business (`#/b/<id>`) that records which ad an order came from.
- [x] **Promote** screen: the week's drafts with why each was chosen, Approve / Edit / Skip, "Copy and open", "I posted it".
- [x] Earnings: an "Ads" line with posts, orders and revenue.
- [x] Tests in `test/promote.test.mts`.
- [ ] Later: posting through Meta's Graph and Threads APIs and the X API, after the owner connects the account. Check app review and X's prices first.

## 8. Leads: events that will need food — Evan (new step)

See `docs/feature-leads.md` and `docs/handoff/leads.md`. String finds event pages, or the owner pastes a link. Proof reads the public contact email and drafts an offer; the owner sends it from their own email.

- [x] Model, storage and the `leads` store (cleared on re-seed).
- [x] `leads.mts`: read a page (String's extractor, or patterns without a key), check a lead against a business, draft the email.
- [x] `lead-run.mts`, `leads.mts` API, `leads-background.mts`, daily `find-leads.mts`.
- [x] **Leads** screen: paste a link, Find leads now, Approve / Edit / Decline, Open in email, I sent it.
- [x] Seed lead: the real eeg/hack lead while it runs (made-up demo leads removed 2026-12-13).
- [x] Tests in `test/leads.test.mts`.
- [x] Open listing pages and read each event on them; skip ticketing-site pages that aren't events.
- [x] Find and check each event's email or phone (event page, organiser profile, website, web search); drop finds with neither.
- [x] Run a real lead search with `STRING_API_KEY` (2026-12-13).
- [ ] Tune `LEAD_QUERIES` for Westchester: village and school calendars, RunSignup's Westchester races.
- [ ] Later: send through an email provider after approval; count leads on Sources and Earnings.
