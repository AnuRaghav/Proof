# Feature: advertising that a business caters

A new step for Proof, after finding requests. Owner: **Zach**. Status: **planned, not built** (written 2026-12-12).

## The idea

Finding requests waits for people to ask. Advertising tells people first. Proof prepares posts for the business's own social accounts, saying it caters, what it offers, and how to order. String's agents decide what to say and when, from what people nearby are actually asking for. The owner approves every post before it goes out.

Example, for Sunshine Bagels on a Monday in December:

> Office breakfast this Friday? Sunshine Bagels in Ardsley caters: a bagel platter for 12 is $65, a brunch spread for 40 is $290. Order 2 days ahead for pickup: [order link]

## Decisions so far

- **The owner approves each post.** Proof's rule stays: nothing goes out without the owner's approval (`PRODUCT.md`, `CLAUDE.md`). Nothing is posted automatically.
- **Only the business's own accounts:** Instagram, Facebook Page, X and Threads. No Facebook groups, no Reddit, no messages to people.
- **Wording from templates in code**, the same as replies (Track B). Items and prices always come from the menu.

## What String can and can't do (checked 2026-12-12)

From String's docs ([docs.usestring.ai](https://docs.usestring.ai/), [site catalog](https://docs.usestring.ai/sites)):

- **String can't post to social media.** Its Instagram, Facebook Pages, X and TikTok integrations are read-only and see what a signed-out visitor sees. There's no way to connect a business's account, and Threads isn't in the catalog.
- **String can read**, which is what this feature needs from it:
  - the business's own public posts (Instagram `posts`, Facebook Pages `posts`, X `posts`), so new ads don't repeat old ones and match how the shop already talks;
  - the requests Proof has found, so ads speak to what people nearby ask for ("office breakfast", "shiva platters", "kids' party for 30");
  - other local caterers' public posts, to see what's being offered and when.
- **String Browser** could in principle drive a logged-in account, but the docs don't say it's supported for social sites. It would mean storing the owner's social login, so **don't use it for posting**.

So String plans and checks; the post itself goes out through the owner (first version) or the platforms' own APIs (later).

## How it works

1. **Plan** (String, weekly, scheduled function). For each business, pick up to 2 posts for the coming week:
   - **what's in demand:** the last 30 days of requests Proof found near the business (food, headcount, day of week), matched or not;
   - **what's coming:** the business's open dates (not blocked), holidays and seasons (graduations, Thanksgiving week, holiday parties), and its notice time, so an ad never offers what the shop can't make in time;
   - **what it already said:** its own recent public posts, read through String, so ads don't repeat.
2. **Draft** (code). A template filled from the menu: one or two items with price and how many they serve, the minimum order and notice, pickup or delivery, and the order link. One version per platform (length, hashtags on Instagram).
3. **Approve** (the owner, in the app). A new **Promote** screen lists the week's drafts with why each was chosen ("12 office-breakfast requests near you this month"). Approve, edit or skip each one.
4. **Post.**
   - **First version:** **Copy and open**: copies the text, downloads the image if there is one, and opens the platform. The owner posts it, then taps "I posted it". This is the same pattern as replies.
   - **Later:** post through each platform's official API after the owner connects the account (see "Posting through the platforms").
5. **Measure.** Every ad links to the business's order page with an ad id, so orders from ads are counted. Earnings gets an "Ads" line: posts, clicks if the platform reports them, orders and revenue.

## New pieces to build

- **A standing order page per business.** Today the order page is per draft (`#/o/<draftId>`), made when a reply is approved. Ads need one that isn't tied to a request: `#/b/<businessId>`, with the menu and pay (Track C's `OrderPage` reused).
- **Model additions (`model.mts`, additions only):**
  - `Ad`: `id`, `businessId`, `platform` ("instagram" | "facebook" | "x" | "threads"), `text`, `items`, `why` (the reasons shown to the owner), `status` ("drafted" | "approved" | "posted" | "skipped"), `scheduledFor`, `postedAt`, `postUrl`, `sandbox`.
  - `Order.adId?`: the ad an order came from.
  - Optional `Business.socials?`: the business's public profile URLs, so String can read its posts.
- **Files (Zach owns):**

| Area | Files |
|---|---|
| Lib | `netlify/lib/promote.mts` (planning and drafting, pure, tested), additions to `string.mts` (read the business's own posts) |
| Functions | `promote-plan.mts` (scheduled weekly), `promote.mts` (`GET /api/promote?business=`, `POST /api/promote` approve / edit / skip / posted) |
| Pages | `src/screens/Promote.tsx`; the standing order page route `#/b/<id>` |
| Tests | `test/promote.test.mts` |

## Rules

- The owner approves every post. No scheduling that posts on its own.
- Prices, items, notice and minimums come from the menu, never from a template's guess.
- No made-up numbers or praise: no "loved by 500 offices", no invented reviews or testimonials.
- Never name or quote a person whose request Proof found, and never link to their post. "People near you are asking for office breakfasts" is fine; "Sarah in Elmsford wants…" is not.
- Demo businesses' ads are labelled sandbox, and the Copy-and-open button says the menu and prices are placeholders.
- At most a few posts a week per platform, so a shop's account doesn't become spam.

## Posting through the platforms (later, to confirm)

Each needs a developer app, the owner to connect their account, and usually a review by the platform. None of this has been checked in detail yet:

- **Instagram and Facebook Pages:** Meta's Graph API can publish to a Page and to an Instagram professional (Business or Creator) account linked to it. It needs Meta app review for the publishing permissions.
- **Threads:** Meta's Threads API has a publishing endpoint; also needs app review.
- **X:** the X API can create posts; access tiers and prices change often, so check before planning on it.

## Open questions

- Do owners want ads at all, or would they rather post themselves? Ask Sunshine Bagels.
- Which platforms does Sunshine Bagels actually use, and are its accounts business accounts?
- Photos: does the shop have catering photos we may use, or text-only posts?
- Does Meta allow a third-party app like Proof to publish for a small business without a long review?

## Prompt for Claude Code

````
Build the advertising feature described in docs/feature-advertising.md. Read CLAUDE.md, PROJECT.md,
PRODUCT.md and that file first, and docs/handoff/*.md for what exists.

Build the first version only:
1. model.mts additions: Ad, Order.adId?, Business.socials? (additions only; keep store.mts schemas in step).
2. netlify/lib/promote.mts: planAds(business, requests, now) → up to 2 Ad drafts a week, each with
   its reasons; template wording, items and prices from the menu; respects notice and blocked dates.
   Pure and tested in test/promote.test.mts.
3. string.mts: read the business's own public posts (String's Instagram / Facebook Pages / X `posts`
   actions) when Business.socials is set; sandbox returns demo posts.
4. promote-plan.mts (scheduled weekly) and promote.mts (GET list, POST approve/edit/skip/posted).
5. The standing order page #/b/<businessId>, reusing OrderPage; orders record adId from ?ad=.
6. Promote.tsx: the week's drafts, why each was chosen, Approve / Edit / Skip, then "Copy and open"
   and "I posted it". Add it to the nav.
7. Earnings: an "Ads" line (posts, orders, revenue).
Nothing posts automatically. Demo data labelled sandbox. Write docs/handoff/advertising.md and update
PROJECT.md "Built today". Ask before assuming anything not in the doc.
````
