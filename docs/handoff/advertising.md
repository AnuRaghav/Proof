# Advertising handoff

Built 2026-12-12 by Zach, straight on `main`, from `docs/feature-advertising.md`. First version: the owner approves every post and posts it themselves ("Copy and open"). Nothing posts automatically.

## What was built

- **`netlify/lib/promote.mts`: planning and wording (pure, tested).**
  - Each week (Monday, New York), up to 2 themes per business, each drafted once per platform. The platforms are the accounts in Setup, or Instagram and Facebook if none are listed.
  - **Themes** come from the foods the business makes, ranked by requests Proof found in the last 30 days that were matched to it or were within its radius (at least 10 mi). Only foods with items on its menu are advertised.
  - **Seasons** (office holiday parties, graduations, Thanksgiving week, …) set the opening line when one runs now or starts within 3 weeks.
  - **No repeats:** a week is planned once; a theme used in the last 3 weeks is skipped; so is anything the shop's own recent posts already mention; the two ads in a week offer different items.
  - **Wording:** "Holiday party at the office? Sunshine Bagels in Ardsley caters: rainbow bagel party platter for 30 ($95), brunch spread for 40 ($290). Order 2 days ahead for pickup, or delivery within 5 mi, $60 minimum. Order here: <link>". Instagram gets "link in our bio" and hashtags instead, because captions can't hold a working link.
  - **Reasons** shown to the owner are counts ("5 requests for bagels near you in the last 30 days"). They never name or quote the people who asked.
- **`string.mts` → `readOwnPosts`:** reads the shop's own public Instagram, Facebook Page and X posts through String's site integrations (`/integrations/instagram/posts` `{handle}`, `/integrations/facebookpages/posts` `{page}`, `/integrations/x/posts` `{account}`). String has no Threads integration and can't post anywhere. Sandbox: none. Not yet tried live: Sunshine Bagels' accounts aren't in Setup.
- **Functions:**
  - `promote-plan.mts`: scheduled Mondays 14:00 UTC (9am New York in winter).
  - `promote.mts`: `GET /api/promote?business=` and `POST` with `plan`, `approve`, `edit`, `skip` or `posted` (posted only after approve).
  - `shop.mts`: the business's own order page data, and starting an order from it.
- **The business's order page `#/b/<id>?ad=<adId>`:** public, phone first. The buyer picks a date (the first one offered meets the notice; blocked dates are refused), a time, optional headcount and items (the ad's items are filled in). "Continue" saves a **direct** request with the buyer's order, marked `fromPage`, and opens the usual order page (`#/o/<draftId>`) to choose pickup or delivery and pay. The paid order carries `adId`.
- **Screens:**
  - **Promote** (new tab, phone and desktop): drafts by week with reasons, Approve / Edit / Skip, then **Copy and open** (X and Threads open with the text filled in; Instagram and Facebook open the account) and **I posted it**. A results line (posts, orders, revenue over 30 days) and **Copy link** for the order page, to put in the bio.
  - **Setup → Social accounts:** a new step.
  - **Earnings:** a "From your posts" line.
- **Model and storage (additions only):** `Ad`, `AdPlatform`, `AdsResponse`, `AdDecision`, `ShopView`, `ShopOrder`; `Business.socials`, `CateringRequest.fromPage`, `Order.adId`; a new `ads` Blobs store, cleared on re-seed.
- **Other files touched:**
  - `requests.mts` leaves page orders off Requests (no reply needed).
  - `sources.mts` leaves them out of finds; paid ones still count as orders from "direct".
  - `whop.mts` `recordPayment` copies `adId` onto the order.
- **Tests:** `test/promote.test.mts` (7 tests). All 48 pass.

## Tried (local, 2026-12-12)

On Sunshine Bagels (sandbox): drafted the week (4 drafts: 2 themes × Instagram and Facebook), approved one, marked it posted. Marking it posted before approving was refused. I then opened its link at phone size, ordered a bagel platter and a doughnut box for Dec 15 and paid in sandbox. The order had `adId` and source "direct", Promote showed "1 posted · 1 order · $113", and Earnings showed the line. Then re-seeded.

## Still to do

- **Posting through the platforms** (Meta Graph API for Instagram and Facebook Pages, the Threads API, the X API) once owners connect accounts. Not started; needs app review (see the feature doc).
- **Abandoned orders:** each "Continue" on the order page saves a direct request, even if the buyer never pays. They're hidden from Requests and Sources, but stay in storage.
- **Images:** posts are text only.
- **Clicks:** only paid orders are counted; visits to the order page aren't.
