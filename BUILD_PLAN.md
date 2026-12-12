# Proof build plan

How three people build Proof with Claude Code. Each phase has a prompt to paste into a fresh Claude Code session at the repo root.

- **Phase 0 (one person):** build the foundation. This covers the shared data layer, the API contracts, sandbox data, stubs for every function, and the page skeletons. Merge it before anyone starts Phase 1.
- **Phase 1 (three people, in parallel):** each person builds one track on their own branch.
  - **Track A:** finding requests with String.
  - **Track B:** matching and approval.
  - **Track C:** businesses and payments.
- **Phase 2 (together):** connect the tracks and rehearse the demo.

## How context is passed on

Claude starts every session knowing nothing. The repo is the context, so every prompt below begins by pointing Claude at the same files:

| File | What it gives Claude |
|---|---|
| `CLAUDE.md` | Overview, commands, conventions (loaded automatically) |
| `PROJECT.md` | The idea, the flow, the **Architecture** section, the stack |
| `PRODUCT.md` | Users, principles, honesty rules |
| `design/brief-catering-requests.md` | Every screen, its states and the demo data |
| `netlify/lib/model.mts` | The data model all tracks share |
| `BUILD_PLAN.md` | This file: who owns what, and the contracts between tracks |
| `docs/handoff/*.md` | What each phase or track actually built, and what is still faked |

To keep that context true as work lands:

1. **Every session ends by writing a handoff note** in `docs/handoff/<phase-or-track>.md`. The note covers:
   - what was built,
   - which files changed,
   - what is still a stub or sandbox,
   - how to try it,
   - and anything another track needs to know.
2. **Every merge updates `PROJECT.md` → "Built today".**
3. **Contracts change only by adding.** New optional fields in `model.mts` or new API fields are fine. Renaming or removing something another track uses needs a message to the team first.

## Who owns what

File ownership keeps merges clean. Phase 0 creates every file below, mostly as stubs, so each track only fills in its own.

| Area | Track A: Finder | Track B: Match & approve | Track C: Business & payments |
|---|---|---|---|
| Netlify functions | `find-requests.mts`, `search-background.mts`, `sources.mts` | `match-background.mts`, `requests.mts`, `decide.mts`, `sms.mts` | `business.mts`, `orders.mts`, `whop-webhook.mts`, `checkout.mts` |
| Shared lib | `string.mts`, `extract.mts` | `match.mts`, `draft.mts`, `notify.mts` | `whop.mts` |
| Pages (`src/screens/`) | `Sources.tsx`, `Earnings.tsx` | `Requests.tsx` | `Setup.tsx`, `Menu.tsx`, `Orders.tsx`, `OrderPage.tsx` (public) |
| Tests (`test/`) | `extract.test.mts` | `match.test.mts` | `whop.test.mts` |

**Shared files.** Phase 0 owns these, and each track only adds to them:
- `netlify/lib/model.mts`
- `netlify/lib/store.mts`
- `netlify/lib/seed.mts`
- `src/lib/api.ts`
- `src/App.tsx`
- `src/components/*`

## Contracts between tracks

```
A writes   requests/{id}  status "found"      ──▶  B reads it
B writes   matches + drafts on the request     ──▶  B's Requests page shows them
B calls    createCheckout(draft)  (whop.mts)   ──▶  C implements it; returns a checkout URL
C writes   orders/{id} on payment              ──▶  C's Orders page, A's Earnings page read it
C writes   businesses/{id}                     ──▶  B's matching reads it
```

- **Sandbox first.** Any external API with no key set (`STRING_API_KEY`, `WHOP_API_KEY`, `TWILIO_*`) falls back to sandbox behaviour and labels the result as sandbox. That way every track runs end to end on day one without waiting for the others.
- **Environment variables:** `STRING_API_KEY`, `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`. Set them in Netlify, and in `.env` locally. `.env` is gitignored, so never commit it.

---

## Phase 0: Foundation (one person)

Branch: `phase-0-foundation`. Paste this:

````
You are building the foundation for Proof so three people can then build features in parallel without merge conflicts.

Read first, in full: CLAUDE.md, PROJECT.md (especially "Architecture"), PRODUCT.md, design/brief-catering-requests.md, netlify/lib/model.mts, BUILD_PLAN.md. The earlier version of the app (commit 12928ca) had working Netlify functions, Blobs storage, a String client (netlify/lib/string.mts), zod schemas, node:test tests and Twilio; look at it with `git show 12928ca:<path>` and reuse its patterns.

Build:

1. Dependencies: add back @netlify/blobs, @netlify/functions, zod; add a "test" script (`node --test test/*.test.mts`).
2. netlify/lib/store.mts: typed get/list/put helpers over Netlify Blobs stores "businesses", "requests", "orders", "outcomes", using the types in model.mts. Add zod schemas for each model type next to the types, so functions validate what they read and receive.
3. netlify/lib/seed.mts: the sandbox data from the design brief (the Union Square demo bakery with its menu; a sushi shop so matching has a second business; the three demo requests; a few past orders for Earnings), all marked sandbox. An idempotent `ensureSeed()` that writes it to Blobs when the stores are empty.
4. Every Netlify function and lib file in BUILD_PLAN.md's "Who owns what" table, as a working stub:
   - API functions return seed data in the final response shape, validated with zod.
   - Scheduled/background functions exist with their schedule config and log "not built yet".
   - Lib functions have their final signatures and a sandbox implementation:
     - `string.mts` `searchSource(source): Promise<RawPost[]>` returns seed posts.
     - `extract.mts` `toRequest(post): CateringRequest | null`.
     - `match.mts` `matchRequest(req, businesses): Match[]`.
     - `draft.mts` `draftReply(req, business): Draft`.
     - `whop.mts` `createCheckout(draft, business): Promise<{ url: string; sandbox: boolean }>` returns a link to the local public order page.
     - `notify.mts` `alertOwner(business, request)` logs.
   Write each signature's doc comment so the owning track knows exactly what to implement.
5. src/lib/api.ts: one typed client function per API endpoint (list requests, decide on a draft, get/update business, list orders, list sources and stats, get a checkout), returning model types. Loading and error states use the existing LoadingRows and ErrorNote in src/components/parts.tsx.
6. Pages: create every screen file from the table, each fetching its data through api.ts and showing it plainly (a list or table is fine; the owning track designs it properly). Wire routes in src/App.tsx. Add the public order page at `#/o/<draftId>`, rendered without the Shell. Keep the existing nav, themes and components. Every sandbox value shows the existing SandboxTag.
7. Tests: one example test per test file in the table, passing against the sandbox implementations.
8. docs/handoff/phase-0.md: what exists, every stub and what it fakes, how to run locally (`pnpm dev` runs functions through the Netlify Vite plugin), the env vars, and anything the tracks should know. Update PROJECT.md "Built today".

Rules: follow CLAUDE.md; don't change the product idea or the design system; nothing is sent to a buyer without owner approval; sandbox data is always labelled. Finish with `pnpm typecheck`, `pnpm test` and `pnpm build` passing, and the app showing the demo data on every page. Then summarise what each track can start from.
````

---

## Phase 1: Tracks (three people in parallel)

Start once Phase 0 is merged. Each person branches from `main`. Each prompt begins with the same context block:

````
Read first, in full: CLAUDE.md, PROJECT.md (especially "Architecture"), PRODUCT.md, design/brief-catering-requests.md, netlify/lib/model.mts, BUILD_PLAN.md, and every file in docs/handoff/. You own only the files listed for your track in BUILD_PLAN.md "Who owns what"; shared files may only gain additions. Keep the sandbox fallback working when API keys are missing. Before finishing: `pnpm typecheck`, `pnpm test`, `pnpm build` pass; write docs/handoff/<your track>.md (built, files, still faked, how to try it, notes for other tracks); update PROJECT.md "Built today".
````

### Track A: Finding requests with String

Branch: `track-a-finder`. Paste the context block, then:

````
Your track: Finder. String agents find people asking for catering in public social posts and stories, forums and the open web, and save them as CateringRequests.

Build:
1. netlify/lib/string.mts: implement searchSource(source) with the String API (see the earlier client at `git show 12928ca:netlify/lib/string.mts`; key in STRING_API_KEY). Cover social posts, social stories, forums (start with Reddit NYC communities) and the web. Stories expire after 24 hours, so they are searched most often. Public content only, never private accounts or closed groups. Keep each source's query and scope in one config object so it is easy to tune.
2. netlify/lib/extract.mts: implement toRequest(post). Drop posts that aren't real requests (jokes, reviews, someone who already chose a place); pull out food, headcount, event date, place, diets and budget; score 0–1 how likely it is to become an order. Store the post text and URL only, never profile data about the poster. Dedupe by URL.
3. netlify/functions/find-requests.mts (scheduled) starts search-background.mts per source; search-background.mts runs searchSource → toRequest → saves new requests with status "found" and records counts per source. Stories run more often than other sources.
4. netlify/functions/sources.mts: per source, on/off, found this week, matched, orders won (orders come from Track C's store; read only).
5. src/screens/Sources.tsx and Earnings.tsx, designed per the brief: source cards, a feed of recent finds (including ones that went to other businesses), and the found → matched → replied → paid funnel with revenue by source.
6. test/extract.test.mts: real-looking request posts and non-requests, with expected extraction.

Done when: with a String key, a run finds and saves real public requests; without one, sandbox posts flow through the same code; Sources and Earnings show the results honestly labelled.
````

### Track B: Matching and approval

Branch: `track-b-match`. Paste the context block, then:

````
Your track: Match & approve. Turn each found request into ranked matches with a drafted reply, and give the owner a fast way to approve, edit or decline.

Build:
1. netlify/lib/match.mts: matchRequest(req, businesses) in plain code, predictable and testable. Hard checks: makes that food, within delivery radius, meets minimum notice, not a blocked date, can reach minimum order. Rank the rest, and record human-readable reasons ("makes sushi · 1.2 mi · free Dec 19") and warnings ("no gluten-free cake on the menu").
2. netlify/lib/draft.mts: draftReply(req, business): a short, friendly reply clearly from the business, with suggested menu items, quantities and total sized to the headcount. It may use an LLM for wording, but the items and price come from code.
3. netlify/functions/match-background.mts: picks up "found" requests, matches against all businesses, saves matches and drafts, sets status "matched" (or "skipped"), calls alertOwner.
4. netlify/functions/requests.mts and decide.mts: list a business's matched requests; approve / edit / decline a draft. On approve, call createCheckout from whop.mts (Track C implements it; use the stub until then), save the payment URL and mark the draft approved.
5. src/screens/Requests.tsx, the home screen, designed per the brief: request card with source, story countdown, what Proof understood, why it matched, warnings, the draft, and Approve / Edit / Decline. After approving: "Copy reply and open post" (in v1 the owner posts the reply from the business account; mark the draft "sent" when they confirm). Empty, expired and warning states from the brief.
6. netlify/lib/notify.mts: in-app alert (unread count on the Requests tab); web push if time allows. netlify/functions/sms.mts: Twilio backup, so "YES" by text approves the latest draft; only active when TWILIO_* keys are set.
7. test/match.test.mts: each hard check, ranking, and the demo requests from the brief matching as described there.

Done when: the demo requests show on Requests with the right matches and reasons; approving produces a checkout link; nothing is ever sent without approval.
````

### Track C: Businesses and payments

Branch: `track-c-business`. Paste the context block, then:

````
Your track: Business & payments. Businesses describe what they make and get paid through Whop; buyers order and pay on the public order page; paid orders show up for the owner.

Build:
1. netlify/functions/business.mts and src/screens/Setup.tsx, Menu.tsx: the setup steps from the brief (what it makes, location and delivery radius, catering menu, minimum order, notice, blocked dates, connect Whop, alerts). Validate with the zod schemas in store.mts.
2. netlify/lib/whop.mts: createCheckout(draft, business) using Whop's API (WHOP_API_KEY), returning the checkout URL; webhook signature check. Read Whop's current docs first and confirm in docs/handoff/track-c.md whether Whop allows food sales and how payouts reach the business; if not, note the fallback (Square, per PROJECT.md). Without a key, return the sandbox link to the public order page.
3. netlify/functions/checkout.mts and src/screens/OrderPage.tsx (`#/o/<draftId>`, no Shell): the buyer sees the business, the event date, the suggested order already filled in, editable quantities, pickup or delivery, and pays. No account, done in under a minute. In sandbox, a "Pay (sandbox)" button simulates payment.
4. netlify/functions/whop-webhook.mts: on payment, verify, create the Order, mark the draft and request paid, record the outcome in "outcomes".
5. netlify/functions/orders.mts and src/screens/Orders.tsx: upcoming orders by date, a calendar for the next few weeks, and the prep sheet for a chosen day ("Bake sheet" for bakeries).
6. test/whop.test.mts: webhook verification, order creation, sandbox checkout.

Done when: a business can be set up from scratch; an approved draft's link opens the order page; paying (real or sandbox) creates an order that appears on Orders.
````

---

## Phase 2: Integration and demo (together)

Once all three tracks are merged, one person pastes this:

````
Read CLAUDE.md, PROJECT.md, PRODUCT.md, design/brief-catering-requests.md, BUILD_PLAN.md and every file in docs/handoff/. All three tracks are merged.

1. Run the whole flow end to end, in sandbox and then with whatever real keys are set: a search run finds a request → it matches the demo bakery → the owner approves → the checkout link opens the order page → payment creates an order → it appears on Orders, Sources and Earnings. Fix anything that breaks between tracks.
2. Check every screen against the brief's states (empty, expired, warning, declined, payment failed, Whop not connected) in both themes on a phone-sized window.
3. Check the honesty rules: sandbox labelled everywhere, every request shows where it was found and why it matched, nothing sent without approval.
4. Write docs/demo.md: a 3-minute demo script for hackathon judges using the demo data, with a reset step (re-seed) between runs.
5. Update PROJECT.md "Built today" and "Open questions" with what we learned.
````
