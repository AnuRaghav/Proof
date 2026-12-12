# Tasks

Demo: **Sunday 13 December, 8:00am**. Drawn from `PRODUCT.md` and `PROJECT.md`.

**Owners (proposed split, change freely):**
- **Anu:** backend and texts (`netlify/`). Anu wrote the code so far, so takes the forecast and Twilio work.
- **Zach:** app screens (`src/`): catering menu, order page, dashboard.
- **Evan:** channels, open questions and the demo script.

Rules that apply to every task (from `PRODUCT.md`): every number shows where it came from; sandbox data is always labelled sandbox; no invented accuracy, revenue or waste figures; 44px tap targets, WCAG AA contrast.

---

## 1. Spare capacity per day — Anu

- [ ] Add a shop-set maximum per product to the shop settings (`netlify/lib/shop.mts`, `schema.mts`, `GET|POST /api/shop`).
- [ ] Work out spare capacity per product for tomorrow: maximum minus forecast (`netlify/lib/forecast.mts` or a new `capacity.mts`). Code does the arithmetic.
- [ ] Save it with the nightly sheet and return it from `GET /api/report`.
- [ ] Tests in `test/` for the capacity arithmetic.
- [ ] **Zach:** add the maximum-per-product field to Shop setup (`src/screens/Setup.tsx`) and show spare capacity on Tomorrow, with where the number came from.

## 2. Catering menu and order page — Zach

- [ ] Catering menu in Shop setup: trays such as a dozen bagels with spreads, a pastry box, coffee; price, notice period and how many units of capacity each tray uses.
- [ ] Public order page: shows only what fits tomorrow's spare capacity; takes name, contact, pickup/delivery time and headcount.
- [ ] **Anu:** endpoint to save the catering menu and receive order requests (Netlify Blobs).
- [ ] Payment link on the order page: Whop if it allows food (see Open questions), otherwise a clearly labelled placeholder for the demo.

## 3. Nightly availability — Anu

- [ ] Extend the nightly run (`netlify/functions/nightly.mts`) to text the owner what to turn on, e.g. "room for N dozen tomorrow, set ezCater notice to 4h".
- [ ] Google "available tomorrow" post: build only once API access is approved (not before the demo, see Channel setup).

## 4. Instant quote flow — Anu

- [ ] On an incoming request: check capacity, draft a quote with price, time and payment link.
- [ ] Text the owner the quote; a "YES" reply (`netlify/functions/sms.mts`) approves it and sends it to the buyer.
- [ ] Paid or approved orders go onto the bake sheet.
- [ ] Webhook tests in `test/webhook.test.mts` for the YES path.

## 5. Dashboard view — Zach

- [ ] Side-market orders and revenue next to the forecast (Tomorrow and History screens).
- [ ] Label every sandbox or demo order as sandbox.

## 6. Channel setup — Evan

- [ ] **Google Business Profile:** submit the API access request now (about 14 days, so it won't be live for the demo).
- [ ] **Yelp Request a Quote:** check what a catering business needs to sign up.
- [ ] **ezCater:** confirm current requirements for joining and the reply-time expectation.
- [ ] **CaterCow and Sharebite:** read the applications; note minimums, notice and delivery rules.
- [ ] Do not sign up the real shop or accept any terms without the team agreeing first.

## 7. Open questions — Evan

- [ ] **Volume:** ask real bakeries how often urgent catering requests reach them and how many become orders.
- [ ] **Fees:** CaterCow's and Sharebite's fees.
- [ ] **Whop:** does it allow food sales and pickup? Tell Zach before the order page's payment step is built.
- [ ] **City directory:** how to get onto NYC's production caterer list (Mayor's Office of Media and Entertainment).
- [ ] **Sponsor:** who "Peri" is and whether the demo should use it.
- [ ] Write answers back into `PROJECT.md`.

## 8. Hackathon demo prep — Evan (with everyone)

- [ ] Demo script: the sandbox Union Square bakery, tomorrow's forecast, spare capacity, an urgent "breakfast for 40 tomorrow at 8" request, the quote, the owner's YES text, the order on the bake sheet.
- [ ] Short pitch: the orders the regular supplier can't take, and knowing the night before how much room each day has. No "first to forecast" or "first marketplace" claims.
- [ ] **Anu:** run the nightly job on the published deploy so the sheet is filled before 8am; check the Twilio number points to `/api/sms`.
- [ ] **Zach:** check the app on a phone in light and dark mode.
- [ ] **Everyone:** full run-through on https://proof-forcaster.netlify.app before the demo.
