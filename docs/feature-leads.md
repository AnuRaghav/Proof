# Leads: events that will need food

Added 2026-12-12. Requests are people who already asked for catering; they're rare in public (the first live run kept 2 of 48 posts). **Leads** are events that will need food but where nobody has asked yet: hackathons, races, tournaments, school staff days, office openings. Their pages are public and list the date, place, headcount, meals and often a contact email.

**Example:** [eeg/hack](https://hack.nyueeg.org/), the hackathon this project was built at. It runs Dec 11–13, 2026 at Bilt's NYC office (837 Washington St) for 150 student builders, serves breakfast on Sunday at 9:00, and lists eeg@stern.nyu.edu.

## How it works

1. **Find.** Every morning, String searches Google for event pages in NYC and Westchester, mostly on event sites: Luma, Eventbrite, RunSignup, Devpost and Meetup. The queries are in `LEAD_QUERIES` in `netlify/lib/lead-run.mts`. The owner can also paste an event's link on the Leads screen.
   - **Listing pages** show many events on one page: Eventbrite's `/d/` pages, `?page=` URLs and Luma's city pages. They aren't read as a lead. String opens them (up to 4 a run), and each single-event page they link to is read instead.
   - **Other ticketing-site pages are skipped:** sign-up forms, donation and sponsor pages, and Devpost project pages. On those sites only real event pages are read.
   - **Social posts and events** (Facebook, Instagram, LinkedIn, X, Threads, Nextdoor; `socialQueries` in `lead-run.mts`) are read from Google's listing only: the title and snippet String's search returns. The posts themselves are never opened, since most sit behind a login and Meta's terms forbid automated collection.
     - The queries name the next two months ("Jan" 2027, "NY on Jan"), because social results from the past month are mostly about events that already happened.
     - `readListing` reads the date, time, town, organiser ("Hosted by…", "Event in White Plains, NY by…") and a cut-off title finished from the link.
     - Sales, online events and webinars are left out. A recurring event listed once per date is read once.
     - The contact comes from an email printed in the listing (if its domain takes mail), else from a web search for the organiser or event, whose pages must name it. Social pages are never opened in that search either.
     - Cards say "From Facebook" and so on.
   - **Read cap:** each run reads up to 20 events, alternating between search results and events from listing pages. The rest are read on later runs.
2. **Read.** String's extractor reads each page against `LEAD_SCHEMA`: is it an upcoming event, its name, kind, dates, place, headcount, meals with times, organiser and public contact email. With no key, or if String fails, `readEventPage` reads the page with patterns instead. That reader is rougher but handles the hackathon page fully.
3. **Find the contact.** `findContact` (`lead-run.mts`) looks for the organiser's email or phone, in order:
   1. The event page.
   2. The organiser's profile on the ticketing site (Eventbrite `/o/`, Luma, Meetup).
   3. The organiser's own website and its contact page.
   4. A String web search for the organiser.

   A detail only counts if it's printed on a page that is the event's own site or names the event or organiser. Emails also need a domain that accepts mail (a DNS MX check).

   Junk is ignored: noreply addresses, the ticketing site's own addresses, phone numbers on ticketing-site pages (those are the site's support line), and toll-free numbers. The card shows where the contact was found, with a link.

   **An event String found with no checked email or phone is dropped.** A pasted link is kept, with a warning. A phone-only lead gets a **Call** button, and the email becomes the owner's notes.
4. **Check.** `checkLead` decides whether the business can feed the event:
   - **Hard checks** for leads String found: the event isn't over; it's somewhere we can place; it's within the owner's lead distance (set on the Leads screen, 15 mi by default, 25 mi for events of 100+ people). Past the delivery radius it shows with a warning to offer pickup or a delivery fee (events of 100+ people are offered up to 25 mi away, with a warning); the business makes the meal (no breakfast-only events for a sushi shop); the day isn't blocked.
   - **A link the owner pasted** turns those same checks into warnings, because it's their call.
   - **Other warnings:** short notice, no headcount, no email on the page.
   - **Meals:** when the page has no schedule but the name says "Breakfast" (or brunch, lunch, dinner), that's the meal.
   - **Cleaning up what the extractor returns:** a "meal" whose label names no food (such as the date line) is dropped. A breakfast with no time starts with the event. When the place is only a venue name, the town printed just after it on the page is added ("New York Athletic Club - Travers Island, Pelham Manor").
5. **Draft.** `draftLeadEmail` writes the offer from a template:
   - The quote is the cheapest order from the menu that feeds the headcount.
   - It includes the business's order page link.
   - It says "if this one is covered, we'd love to feed your next event".
   - When it's short notice, it asks them to reply today.
6. **Approve and send.** The owner chooses Approve, Edit or Decline, then **Open in email**. That opens their own mail app with the email filled in. They press send, then tap **I sent it**. Nothing is sent by Proof.

## Watching String work

While a search runs, the Leads screen shows String's browser live, with a log of each step next to it: the Google searches, each event list and event page it opens, each page it checks for a contact, and what it kept or dropped.

- **Agents:** the search opens 3 String Browser sessions (`AGENTS` in `lead-run.mts`; String's Free plan runs 3 at a time). Each is an agent with one tab (`netlify/lib/string-browser.mts`).
  - The agents share one queue: each takes the next event list or event as soon as it's free, then reads that event and looks for its contact in its own tab, so its live view shows what it's reading.
  - A page a tab can't open is read through String's fetch instead.
  - If fewer sessions open, the search runs with the ones it has. If none open, it reads 4 pages at a time without a live view.
- **No page twice:**
  - Every page opened in a run is remembered by one spelling of its link (`sameUrl`: no tracking parameters such as Eventbrite's `?aff=`, no `#`, no trailing slash). A second agent asking for it gets the first answer without opening it again.
  - Events already saved or turned down in earlier runs are skipped.
  - An event that matches a saved lead's name and first day (`sameEvent`), under another link, isn't saved again.
  - Only one search runs at a time: a second start gets a 409.
- **The live view:** each session's `watchUrl`, a read-only link that lasts an hour or until the session ends, embedded in an iframe. The links are on the run record (`agents`) only while the run is going.
- **Cleanup:** the sessions end when the run finishes or fails. Each also has a 14-minute limit, so a crashed run can't leave one running and billing.
- **The log:** the run record keeps its last 120 steps, each marked with the agent that took it. After the run, the screen shows them under "What String did on the last search".
- **Not covered:** a pasted link is still read without the live view, since the screen just waits for its answer.

## Rules

- **The email is never guessed.** It must be on the page, and an address the extractor returns that isn't in the page text is dropped. With no email, the card says to contact them through their page.
- **Real leads go to every business; demo leads only to demo businesses.**
- **Owner decisions are kept.** Once the owner approves, edits, sends or declines, re-matching keeps the email as it is.
- **The seed has one lead:** the real eeg/hack lead, while it's running. The made-up Westchester leads were removed on 2026-12-13, so every other lead comes from a real search or a pasted link.

## Files

| File | What it does |
|---|---|
| `netlify/lib/leads.mts` | Pure rules: `LEAD_SCHEMA`, `buildLead`, `readEventPage`, `checkLead`, `draftLeadEmail`, `matchLead` |
| `netlify/lib/lead-run.mts` | Search through String, read pages, `runLeadSearch`, `matchLeads`, `addLeadFromLink`, the seeded eeg/hack lead |
| `netlify/functions/leads.mts` | `GET /api/leads?business=`, `POST /api/leads` (search, add, approve, edit, decline, sent) |
| `netlify/functions/leads-background.mts` | One lead search (up to 15 min) |
| `netlify/functions/find-leads.mts` | Daily at 7am New York |
| `src/screens/Leads.tsx` | The Leads tab: paste a link, Find leads now, cards with the email |
| `netlify/lib/string-browser.mts` | String Browser session with a live view; opens pages over CDP |
| `test/leads.test.mts` | 26 tests |

## Not built yet

- **Sending from Proof.** It would need an email provider (such as Resend or Gmail) connected to the owner's address. Approval would still be required.
- **Replies and outcomes.** Replies go to the owner's inbox. Leads don't yet count on Sources or Earnings.
- **Search queries need tuning.** The live runs on 2026-12-12 found mostly NYC nightlife and tech events: real, with checked contacts, but not near Sunshine Bagels. More Westchester sources would help, such as village calendars, school district calendars and RunSignup's Westchester races.
