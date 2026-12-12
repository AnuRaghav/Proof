# Proof: project direction

Agreed on 2026-12-12. This is the idea we are building. Read it before changing the product.

## The idea in one line

Proof turns a bakery's spare capacity into extra revenue by selling it, automatically, in side markets the owner has no time to work: catering and office breakfast orders first. The owner only approves; nobody has to look after it.

## Why

- Small bakeries leave money in side markets: catering, office orders, wholesale, preorders and more. They don't skip these because of the baking. They skip them because of the work around it: listings, quotes, replies, notice periods, invoices and chasing payment.
- Customers who already have a regular supplier won't switch because of a cold pitch. A small shop wins **the orders the regular supplier can't take**:
  - **Short notice:** "breakfast for 40 tomorrow at 8".
  - **Wrong location:** a one-off event near our shop.
  - **Too big:** overflow beyond what the usual place can make.
  - **Someone new:** a new office or a new office manager, with no habit yet.
  - **A special diet:** kosher, gluten-free or nut-free.
- Being first to say yes wins urgent orders. Most small shops reply hours later or never.

## What Proof does

1. **Knows tomorrow tonight.** The nightly forecast (sales + weather, street events, subway, schools) gives tomorrow's expected demand and so the **spare oven capacity** per day. This is already built.
2. **Puts the shop where urgent buyers look,** with one catering menu: trays such as a dozen bagels with spreads, a pastry box, coffee.
3. **Opens short-notice ordering only on days with room,** sized to the spare capacity.
4. **Answers requests within minutes** with a quote, a pickup or delivery time and a payment link. The owner approves by text ("YES").
5. **Puts paid orders on the bake sheet** and measures what the side market earned.

## The moat

Side-market orders earn less margin than counter sales, so they only pay when they fill ovens that would otherwise sit idle. Proof is the only tool that knows the night before how much room each day has. It offers short-notice orders only when the shop can make them, and every order and outcome sharpens the forecast. Features can be copied; a record of how each shop's spare capacity sells does not copy quickly.

## Channels, in order

| Channel | Access | Fees | What Proof automates |
|---|---|---|---|
| **ezCater** | Open to shops offering prepared drop-off catering, paid by bank transfer; an older version also asked for a physical shop | 15% + 2.99% card fee; lower on orders through the shop's own site | No open API. Nightly "room for N dozen tomorrow, set notice to 4h" text to the owner; fast alert on each order. ezCater reportedly expects a reply within about 15 minutes |
| **Google Business Profile** | API needs an approved access request, a Google Cloud project and a website (about 14 days) | Free | Fully: catering food menu and a nightly "available tomorrow" post |
| **Yelp "Request a Quote"** | Free for catering businesses | Free | Instant draft quote with a capacity check and a payment link; Yelp shows response speed publicly |
| **Direct requests** (email, text, website) | Ours | Card fees only | Same instant quote flow |
| **CaterCow, Sharebite (NYC office catering)** | By application; CaterCow says it favours demand, the shop sets minimums and notice per package and must deliver itself | Not published | One-time setup; later, availability reminders |

Not first:
- **Film crews:** set caterers usually handle breakfast. If we pursue them, sell to production caterers as a supplier.
- **Delivery apps:** DoorDash and Uber Eats APIs are partner-only.
- **Too Good To Go:** has no API.

## Stack

| Part | What it does |
|---|---|
| **String** | Web data: city signals, finding nearby demand and leads |
| **Netlify** | A scheduled nightly run, background functions for longer agent work (up to 15 min), and Blobs for storage |
| **Whop** | Payment links and checkout. It has no pickup tools and no stated food policy, so check it allows food; Square pickup orders are the fallback for shops already on Square |
| **Twilio** | Owner approvals and alerts by text |

## Built today

- Nightly signals and a saved sheet, the forecast, the sandbox register for one demo Union Square bakery, a text reply, and the dashboard (light and dark).
- Installable on a phone.
- Live at https://proof-forcaster.netlify.app.

## Next to build

1. **Spare capacity per day:** from the forecast plus a shop-set maximum per product.
2. **Catering menu:** in Shop setup, plus a public order page with a payment link.
3. **Nightly availability:** text the owner what to turn on; post to Google once API access is approved.
4. **Instant quote flow:** for incoming requests, with YES approval by text; paid orders go onto the bake sheet.
5. **Dashboard view:** side-market orders and revenue next to the forecast.

## Open questions

- **Volume:** how often urgent requests actually reach a small bakery through these channels, and how many become orders. Ask real shops.
- **Fees:** CaterCow's and Sharebite's fees.
- **Whop:** whether it allows food sales and pickup.
- **City directory:** how to get onto NYC's production caterer list (Mayor's Office of Media and Entertainment).
- **Sponsor:** who the hackathon sponsor "Peri" is.

## Sources

- Research report: `reports/Bakery ancillary revenue automation.md`, with notes in `research_notes/Bakery ancillary revenue automation/`.
- Channel checks (2026-12-12):
  - ezCater: [requirements](https://catering.ezcater.com/help/whats-required-to-join-the-ezcater-marketplace), [fees](https://catering.ezcater.com/en/help/selling-fees), [lead time](https://catering.ezcater.com/help/want-more-orders)
  - [CaterCow](https://catercow.com/get-more-catering-business)
  - [Sharebite](https://sharebite.com/how-it-works/restaurants)
  - [Google Business Profile API FAQ](https://developers.google.com/my-business/content/faq)
  - [Yelp Request a Quote](https://searchengineland.com/yelps-updated-request-a-quote-and-new-nearby-jobs-provide-lead-gen-for-smbs-339368)
  - [Set catering (StudioBinder)](https://www.studiobinder.com/blog/what-is-craft-services-on-a-movie-set/)
