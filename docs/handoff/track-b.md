# Track B handoff: matching and approval

Built 2026-12-12 by Zach (Evan's track, taken over), straight on `main`. Team choices for this build: reply text from templates in code (no LLM), alerts in the app only (no Twilio).

## What was built

- **`netlify/lib/match.mts`: the matching rules.** One business against one request:
  - **Hard checks** (a failure drops the business, with the reason): makes that food; inside the delivery radius; enough notice (`minNoticeHours`); not a blocked date; a stated budget that reaches the minimum order; the event hasn't passed.
  - **Warnings** (shown on the card, lower the score): no date, town or headcount in the post; "they didn't say what food"; a diet the menu can't meet ("no gluten-free bagels on the menu").
  - **Reasons:** "makes bagels and coffee", "3.2 mi away", "free Dec 18".
  - Food is matched by word groups (bagels, sandwiches/wraps, sushi, African, ...) against the business's cuisines and menu names. A bakery also counts as making pastries, cakes, cookies and bread.
  - `hasExpired`: the event has passed, or a story is over 24 hours old, and the owner hadn't approved or sent a reply.
- **`netlify/lib/places.mts`:** requests carry a place name, not coordinates, and there's no geocoding API, so this is a table of about 100 Westchester towns and NYC neighbourhoods. The place comes from `wants.place`, else from the post's words. A post with no known place isn't checked for distance; it gets the warning instead.
- **`netlify/lib/draft.mts`: the reply.** The order is the cheapest menu item that feeds the headcount (12 if the post doesn't say), with the diet if the menu has one; coffee is added for breakfasts; quantities go up to reach the minimum order. The message is a template: "Hi! Sunshine Bagels in Ardsley here, close to Elmsford. We can do breakfast for 30 on Fri, Dec 18: 3 × …, $291. You can order and pay here:". Condolences open the message for a shiva or funeral; missing diets, headcount or date are said plainly. Draft ids are short hashes (`d-` + 16 hex).
- **`netlify/lib/match-run.mts` and `match-background.mts`:** each pass matches every "found" request, drafts a reply per match, saves it as "matched", and marks old requests "expired". It runs after every search (now every run, not only when something was saved). A request nothing fits stays "found" and is tried again next pass.
  - **Demo posts only go to demo businesses; real posts go to every business**, demo ones included, so Sunshine Bagels (sandbox while its menu is a placeholder) sees real Westchester requests. Its card then says the post and person are real and the menu and prices are placeholders, to check before replying.
  - The seed's requests are never re-matched: they're hand-built so the demo's numbers add up.
- **`notify.mts`:** logs the alert. The alert owners see is the count on the Requests tab.
- **`decide.mts`:** refuses to approve an expired request.
- **Requests page:** a count of waiting replies on the Requests tab (phone and desktop; refreshes every minute, after each decision and when the app comes back to the front). "Needs you" is sorted soonest-to-expire first. "Declined" is now "Closed" and also holds expired requests, marked "Expired". With no requests at all, it says String is searching and links to Sources.
- **Tests:** `test/match.test.mts`, 15 tests, including the three demo requests (Elmsford breakfast → the bagel shop only; Hartsdale sushi → the sushi shop only; Dobbs Ferry shiva → a gluten-free warning).

## Tried for real (local, 2026-12-12)

A test business (a Caribbean kitchen in Midtown) matched the real r/AskNYC post String found: "makes African and Jamaican food, 3.2 mi away", warning "no date in the post", a $120 draft. Approving it made the checkout link, and the order page opened with the order filled in. The Requests tab count went from 1 to 0. Then the data was re-seeded.

## Still to do

- **Few real Westchester requests.** String now searches Westchester too (see `track-a.md`), but the first run found none this week. NYC finds are 15+ miles from Ardsley, so they don't match.
- **Edit only changes the words.** Owners can't change the suggested items before approving; the buyer can on the order page.
- **Twilio texts and web push:** not built.
- **A business changing its menu doesn't re-match** requests it already got; new requests use the new menu.
