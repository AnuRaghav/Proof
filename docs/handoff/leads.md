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
