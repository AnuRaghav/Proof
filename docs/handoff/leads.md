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

