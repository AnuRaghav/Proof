# Handoff: Phase 0, foundation

Built 2026-12-12 by Zach. Committed straight to `main` (no `phase-0-foundation` branch). Every track can start from `main` now.

## What exists

Every file in BUILD_PLAN.md "Who owns what" exists and runs. API functions return the seed data in their final shape; lib functions have their final signatures and a sandbox implementation; the doc comment on each says exactly what to build.

| File | State |
|---|---|
| `netlify/lib/model.mts` | Types. **Added** (all optional or new, nothing renamed): `CateringRequest.sandbox`, `Draft.id`, `Match.warnings`, `Order.paidAt`, `Order.sandbox`, `Outcome`, `RawPost`, and the API response types (`BusinessList`, `RequestForBusiness`, `RequestsResponse`, `Decision`, `OrdersResponse`, `SourceStats`, `SourcesResponse`, `CheckoutView`). |
| `netlify/lib/store.mts` | Real. zod schemas for every model type (a compile-time check fails if a schema and its type drift apart), `getItem` / `listItems` / `putItem` / `deleteItem` / `clearStore` over Blobs stores `businesses`, `requests`, `orders`, `outcomes`, and `findDraft(draftId)`. `BusinessUpdateSchema` validates Setup edits. |
| `netlify/lib/seed.mts` | Real. `buildSeed(at)` (pure), `ensureSeed()` (writes when there are no businesses), `resetSeed()`. Exports `BAKERY_ID`, `SUSHI_ID`, `nyTime`, `nyDate`. |
| `netlify/lib/string.mts` | Stub. `searchSource(source)` returns the seed's demo posts plus one post that isn't a request. |
| `netlify/lib/extract.mts` | Stub. `toRequest(post)` recognises seed posts by URL; anything else is null. |
| `netlify/lib/match.mts` | Stub. `matchRequest(req, businesses)` returns the seed's matches for demo requests, nothing for others. |
| `netlify/lib/draft.mts` | Stub, but works: cheapest item per head, quantity from the headcount, total from the menu. |
| `netlify/lib/notify.mts` | Stub. `alertOwner` logs. |
| `netlify/lib/whop.mts` | Stub. `createCheckout` returns `<site>/#/o/<draftId>` with `sandbox: true`; `verifyWebhook` always returns false. |
| `netlify/functions/business.mts` | Real. `GET /api/business` (list, demo bakery first), `GET /api/business?id=`, `POST /api/business?id=` (partial update, validated). |
| `netlify/functions/requests.mts` | Real. `GET /api/requests?business=`: that business's matches only, newest first. |
| `netlify/functions/decide.mts` | Real. `POST /api/decide`: approve (creates the checkout link), edit, decline, sent. Refuses with 409 out of order (e.g. approving twice). |
| `netlify/functions/orders.mts` | Real. `GET /api/orders?business=`, soonest first. |
| `netlify/functions/checkout.mts` | GET real: `GET /api/checkout?draft=` returns only approved or sent drafts (404 otherwise, so a buyer never sees an unapproved offer). No POST / pay yet. |
| `netlify/functions/sources.mts` | Real counts over the last 30 days; "found this week" = last 7. All sources show "on"; no toggle yet. |
| `netlify/functions/whop-webhook.mts` | Stub. 401 for anything unverified (everything, until Track C builds `verifyWebhook`). |
| `netlify/functions/sms.mts` | Stub. 503 without `TWILIO_AUTH_TOKEN`, 501 with it. |
| `netlify/functions/find-requests.mts` | Stub, scheduled hourly, logs. |
| `netlify/functions/search-background.mts`, `match-background.mts` | Stubs, log. |
| `netlify/functions/seed.mts` | **Added** (not in the ownership table, Phase 0 owns it): `POST /api/seed` wipes the four stores and re-seeds. No auth; fine while all data is sandbox. |
| `src/lib/api.ts` | One function per endpoint, `useData`. Re-exports every model type. |
| `src/lib/business.tsx` | **Added.** `BusinessProvider`, `useBusiness()`, `useBusinessData(api.x)`. The switcher choice is saved in localStorage. |
| `src/components/parts.tsx` | **Added** `Page`, `Loaded`, `Pill`. `SandboxTag` now says "Sandbox". |
| `src/components/Shell.tsx` | Business switcher in the sidebar and under the phone header. `Shell` no longer takes `subtitle`; `PhoneHeader` no longer takes `type`. |
| `src/screens/*.tsx` | Plain working versions of Requests, Orders, Menu, Sources, Earnings, Setup and the public `OrderPage` (`#/o/<draftId>`, no Shell). Each track redesigns its own per the brief. |
| `test/*.test.mts` | One example per track file, plus `test/seed.test.mts` (Phase 0) checking the seed adds up. |

## Sandbox data

- **Businesses:** Union Square demo bakery (menu and rules from the brief) and Gramercy demo sushi (3 items, $80 minimum, 3 mi).
- **Requests:** 41 in the last 30 days. The three demo requests from the brief; the bakery's 7 earlier matches (6 replies sent, 3 of them paid, 1 declined); 31 more that went to the sushi shop or to nobody.
- **Orders:** 3 for the bakery: $290 + $95 + $127 = **$512**. Earnings shows 41 found, 9 matched, 6 replies sent, 3 won, $512, all counted by code.
- **Times are relative to when the seed runs:** the story is 22 minutes old, the breakfast is next Friday (the first Friday at least 4 days away), the cake is 7 days out, the sushi the day after the breakfast. The fixed dates in the brief ("Dec 19", "Dec 20") are replaced by computed ones.
- **Re-seed before the demo:** `curl -X POST https://proof-forcaster.netlify.app/api/seed` (or `http://localhost:5173/api/seed`), so the story countdown starts fresh.

## Run locally

    pnpm install
    pnpm dev          # app and functions together, through the Netlify Vite plugin; Blobs are emulated locally
    pnpm test
    pnpm typecheck
    pnpm build

The first request after an empty store seeds it, so the first page load takes a few seconds. Local Blobs persist between runs; `POST /api/seed` resets them. `pnpm test` uses `--experimental-strip-types` because Node 22 doesn't run `.mts` without it.

## Environment variables

None are needed to run in sandbox. Set them in Netlify (and `.env` locally, which is gitignored): `STRING_API_KEY`, `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`. With a key set, the stubs still return sandbox results and log that the real call isn't built.

## Notes for the tracks

- **No sign-in.** Anyone with the URL can switch business, edit a business, approve drafts and re-seed. Fine for the sandbox demo; needs auth before real businesses.
- **Track A:** `toRequest` should give each request an id derived from the URL so reruns don't duplicate. Sources counts live in `sources.mts`; add revenue by week there.
- **Track B:** `decide.mts` already handles the four actions and calls `createCheckout`. In v1 the owner posts the reply; "I posted it" marks the draft sent. `Match.warnings` is new.
- **Track C:** `checkout.mts` needs a POST for paying; the sandbox "Pay" should create the order the same way `whop-webhook.mts` will (Order + `paidAt`, Outcome "paid"). The draft stays "sent" after payment: there is no "paid" draft status; a paid draft is one with an Order.
- **Not built in any track yet:** Whop fees on Earnings, the source on/off toggle, push alerts.
