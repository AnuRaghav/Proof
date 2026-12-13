# Demo script

Sunday 13 December, 8:00am. About 4 minutes. Run it on https://proof-forcaster.netlify.app, on a phone if you can (Requests and the order page are built phone first).

Everything on screen for the bagel shop is sandbox, and labelled so. Say so out loud once: "the shop is real, its catering menu and these requests are demo data, except two real Reddit posts".

## Before the demo

1. **Re-seed** so the times are right ("Story disappears in 23 h", "next Friday"):
   ```bash
   curl -X POST https://proof-forcaster.netlify.app/api/seed
   ```
   This deletes everything saved, including real String finds. Do it first, then step 2.
2. **Real finds:** open Sources and click **Search now** (needs `STRING_API_KEY` in Netlify's environment variables). Wait for the cards to go from "Searching…" back to "Last searched". Real finds show under Recent finds with no Sandbox tag.
3. Open the app on **Sunshine Bagels** (the switcher, top of the page). The Requests tab should show **4** waiting.
4. Check both light and dark mode look right on the phone; pick one and leave it.

Re-seed between run-throughs: approving and paying change the data.

## The pitch (30 seconds)

People ask for catering everywhere: Instagram stories, Reddit, Facebook groups, neighbourhood forums. Nobody collects those requests, so small food businesses never see them. Proof finds them, brings each one to the business that can actually fill it, writes the reply, and takes the payment. The owner only has to say yes.

Don't say "first" or "only" marketplace, and don't quote match rates or revenue we don't have.

## The flow

1. **String finds a request.** Requests, top card: a story, "team breakfast for ~30 people next Friday at our Elmsford office". Point at:
   - "Story disappears in 23 h": stories vanish, so speed matters.
   - What Proof understood: breakfast catering, 30 people, the date, Elmsford.
   - *Say:* String's agents search public posts; stories aren't reachable through String yet, so this one is demo data. Then open **Sources** later to show the real searches.
2. **It matches the bakery, with reasons.** "Matched: makes bagel platters, 2.6 mi away, free Dec 18". *Say:* matching is rules in code, not a guess: it checks the food, the distance, the notice the shop needs and its blocked dates. Switch to the sushi shop for a second: the breakfast request isn't there.
   - Optional: the Dobbs Ferry shiva card shows a warning ("no gluten-free bagels on the menu") and a reply that opens with condolences.
3. **The owner approves.** Read the drafted reply out loud: 3 bagel platters and 3 coffee travelers, $291. Tap **Approve reply**. The Requests count drops by one. *Say:* nothing reaches the buyer until the owner approves, and the owner posts it from their own account.
4. **The checkout link opens the order page.** Tap **Copy reply and open post** (the post is a sandbox address), then open the order page link (`/#/o/d-demo-breakfast`). Show the suggested order already filled in; change a quantity; pick Pickup.
5. **Payment (sandbox).** Tap **Pay $… (sandbox)**. It says no money moved. *Say:* real payments go through Whop: the buyer needs no account.
6. **The order shows up.**
   - **Orders:** the order on Dec 18 in the calendar, and the **Bake sheet** for that day (how many bagels, how many cream cheeses).
   - **Sources:** where requests came from this week, and the real searches: "Last searched … posts checked".
   - **Earnings** (desktop): the funnel from found to paid, revenue by week, Whop fees.

## If something goes wrong

- A card says "failed (…)" on Sources: String's error. Skip the real-finds part; the sandbox flow doesn't need String.
- No requests on Requests: the seed didn't run. Re-seed (step 1 above) and reload.
- The order page says the shop can't take payment: you're on a non-sandbox business. Switch back to Sunshine Bagels.

## Leads (optional, 30 seconds)

Open **Leads**. The top card is real: **eeg/hack**, this hackathon. Proof read its page, found breakfast for 150 on Sunday at 9am and the public email eeg@stern.nyu.edu, and drafted an offer from Sunshine Bagels. Point at the warnings (short notice, 19 mi away) and the line offering their next event. Tap **Approve email**, then **Open in email**: it opens your mail app with the email filled in. Don't send it. To show reading live, paste another event's link into "Know an event? Paste its link".

## Questions to expect

- **Is it spam?** No reply goes out without the owner, from the owner's own account. We only read public posts and keep the post's text and link, nothing about the person.
- **Why would a shop trust the match?** Every card says why it matched and what it can't meet.
- **How many requests are there?** Honest answer: one live week of NYC Reddit and Google found 2 real requests in 48 posts, with only 10 subreddits searched. Volume is our main open question.
