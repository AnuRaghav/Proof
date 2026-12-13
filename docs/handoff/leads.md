# Handoff: Leads

Built 2026-12-12 by Evan, on branch `worktree-leads`, then merged to `main`. See `docs/feature-leads.md` for how it works.

## Tried (local, sandbox, no String key)

- **Re-seeded, then opened Leads on Sunshine Bagels:** 5 leads.
  - **eeg/hack (real):** breakfast Sun 9am, 150 people, eeg@stern.nyu.edu. Warnings for short notice (10 h; the shop needs 48 h) and distance (19.2 mi, outside the 5 mi radius).
  - **Four demo leads:** a tournament, a 5K, a school staff day (no email) and an office opening.
  - **The sushi shop gets none,** since every lead is a breakfast.
- **Pasted https://runsignup.com/Race/NY/DobbsFerry/DobbsFerryHolidayHustle5k.** The pattern reader found a real race on Sun Dec 13, 2026, 1.4 mi away. There was no email or headcount on the page, so the email was drafted with those warnings.
- **Pasted https://example.com/:** refused ("doesn't look like an upcoming event").
- **Edit, approve and "I sent it" work.** "I sent it" before approving is refused.
- **"Find leads now" with no key** just re-matches the demo leads and says so.

## Still to do

- Run a real search with `STRING_API_KEY` and tune `LEAD_QUERIES`.
- Sending through an email provider; counting leads on Sources and Earnings; recording replies and orders won from a lead.

## Listing pages and checked contacts (2026-12-13)

- **Listing pages:** they're opened and the events on them are read. Pages on ticketing sites that aren't events are skipped. Search results are dropped only when no email or phone can be found and checked (see `findContact`).
- **Live runs with String (four runs, while fixing):** a run takes 2–4 minutes. The last full run: 36 results, 1 listing page opened, 5 leads saved, 3 dropped with no contact, 12 not upcoming events.
  - **Example:** the WCA Annual Business Breakfast (Jan 21) was traced from Eventbrite to the organiser's profile, then westchester.org, then its contact page, giving an email and (914) 948-5689.
- **Fixed during the runs:**
  - String returns dates with times, which were being dropped.
  - RunSignup's own support number was taken from a donation page.
  - Eventbrite's careers and status sites were taken as organiser websites.
  - Finds with no place were matched to Sunshine Bagels.
- **Still open:** the queries find little near Ardsley. Add Westchester sources.

## Live view of String's browser (2026-12-13)

- **What it does:** a search now reads pages in a String Browser tab. The Leads screen embeds its live view (`watchUrl`) and shows a log of each step.
  - It refreshes every 3 s while a search runs.
  - The session ends when the run does.
- **Tested live on 2026-12-13:** 21 results, 2 event lists, 76 steps, 5 new leads. It took about 3½ minutes, and no sessions were left running. The watch page allows framing (no `frame-ancestors` header).
- **Billing:** String Browser bills for browser time. The Free plan allows 15-minute sessions and 3 at once, and each run uses one 14-minute session at most.

## Lead distance, places and meals (2026-12-13)

- **Why the WCA Business Breakfast didn't show:** String read it and found its contact, but three things hid it:
  - The extractor gave only the venue, not Pelham Manor, and Pelham Manor wasn't a known town.
  - It took the date line as the meal, at noon.
  - Pelham Manor is 8.4 mi away, past the 5 mi delivery radius.
- **Fixes:**
  - The town is now read from the page text after the venue, and 15 more Westchester towns were added.
  - Labels that aren't meals are dropped, and a breakfast with no time starts with the event.
  - The owner sets the lead distance on the Leads screen (`leadRadiusMiles`, 15 mi by default), using POST /api/leads `{action: "radius"}`. Events past the delivery radius show with a warning.
- **Checked live:** the WCA lead now shows at 15 mi and hides at 5 mi.

## Three agents, no repeats (2026-12-13)

- **Three agents:** a search now runs 3 String agents (browser sessions) on one queue, with a live view each. Each run reads up to 30 events, up from 20.
- **Tested live:** 26 results, 4 event lists, 9 saved and 10 dropped with no contact. It took 287 s, with the steps split 42/42/35 across the agents, and no sessions were left running. That's about 1.5 times the events in about 1.4 times the time of a one-agent run, and it ran alongside another search that was started by hand.
- **Repeats:**
  - Links are compared without tracking parameters, so Eventbrite's `?aff=` copies in lists are the same page.
  - A page is opened once per run.
  - A same-name, same-day event under another link isn't saved again.
  - Only one search runs at a time.
- **Facebook, Instagram and others:** now searched through Google's listings only (see below).

## Social posts from Google's listings (2026-12-13)

- **Sources:** Facebook events and posts, Instagram, LinkedIn events, X, Threads and Nextdoor. They're read from String's Google results (title and snippet) and never opened.
- **What we saw:** past-month results were mostly events that had already happened. Queries that name the next two months return real upcoming Westchester Facebook events, such as "Westchester Annual Gala in White Plains, NY on Jan 23, 2027" and "WINTER LEAGUE! in Hartsdale, NY on Jan 7, 2027".
- **Live run:** 90 results, 39 of them social posts, and 9 social posts read within the 30-event cap. One social lead went all the way through: a Facebook event whose contact was found on the venue's own events page.
  - That contact was the venue's, not the organiser's. The card says where it was found, so the owner can check.
- **Also fixed:**
  - Map and review sites' addresses (`help@mapquest.com`) never count as contacts.
  - Sales and online events from social posts are left out.
- **To tune:** the 30-event cap is shared with event pages, so most social posts wait for later runs.

