# Handoff: Sunshine Bagels as the launch shop

Done 2026-12-12 by Anu. On `main`.

## What changed
- `netlify/lib/seed.mts`: the demo bakery is now **Sunshine Bagels** (`BAKERY_ID = "sandbox-sunshine-bagels"`) at 717 Saw Mill River Rd, Ardsley. The sushi shop is now "Hartsdale demo sushi" (`SUSHI_ID = "sandbox-hartsdale-sushi"`). Request and draft ids are unchanged; menu item ids changed:

  | Old menu item id | New menu item id |
  |---|---|
  | `bagel-breakfast-12` | `bagel-platter-12` |
  | `pastry-box` | `doughnut-box` |
  | `celebration-cake` | `rainbow-party-platter` |
  | `big-breakfast-40` | `brunch-spread-40` |

  `coffee-traveler` is unchanged. Prices are unchanged, so the totals and every test figure stay the same.
- Requests, places and draft wording now fit Westchester. The demo cake request is now a Dobbs Ferry shiva with the warning "no gluten-free bagels on the menu".
- `test/match.test.mts`: two expectations updated to the new demo data ("2.6 mi away", the gluten-free bagels warning).
- `design/brief-catering-requests.md` "Demo business" and `PROJECT.md` "Launch shop" describe the shop, what is real and what is a placeholder.

## Still placeholders
The catering menu, prices, notice, minimum order and delivery radius (the real shop is pickup only). Every request and order is sandbox. Get the owners' permission before showing the shop's name publicly.

## Try it
Re-seed so the old Union Square data is replaced: `curl -X POST http://localhost:5173/api/seed` locally, and `curl -X POST https://proof-forcaster.netlify.app/api/seed` after deploying.
