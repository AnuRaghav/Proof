# Handoff: Track A, finding requests with String

Built 2026-12-12 by Zach (Anu's track, taken over), straight on `main`. **Run against String for real on 2026-12-12** with a key in `.env` (see "First live run"). Add `STRING_API_KEY` in Netlify too (Site configuration → Environment variables) for the deployed site.

## What String can and can't reach (docs.usestring.ai, read 2026-12-12)

- **Reddit:** yes. `POST /v1/integrations/reddit/search` with `query`, `subreddit`, `sort`, `time`, `limit`. $1 per 1,000 rows.
- **Web search:** yes. `POST /v1/search` (Google by default) with `dateRange`, `sortBy`. About $1.20 per 1,000 searches on Starter.
- **Extraction:** `POST /v1/fetch` with `url` and a `jsonSchema` returns the filled object; on failure it returns the page with `extracted: false` and a `reason`. Extraction has an extra fee String doesn't publish.
- **Not reachable:** Instagram/TikTok/Facebook **stories**, keyword search of X, Instagram or TikTok posts, Facebook groups, Nextdoor. So **Stories is off** and says "String can't reach stories yet"; social posts come from Google search limited to x.com, threads.net, instagram.com and facebook.com.

## What was built

| File | What it does |
|---|---|
| `netlify/lib/string.mts` | `stringCall` (auth, timeout, String's error message), `SOURCES` (on/off and a note per source, all tuning in one place), `searchSource(source)`. NYC only: 10 NYC subreddits with one `catering OR cater OR caterer` query each, newest this week; Google for social posts and the web, this week. Keeps post text and link only, never author or profile data. Deduped by URL. |
| `netlify/lib/extract.mts` | `looksLikeRequest` (free keyword check: food + a group or event + asking, under 14 days old) so String isn't paid to read obvious non-requests; `REQUEST_SCHEMA` for String's extractor (is it a request, food, headcount, date, time, place, diets, budget, likelihood); `buildRequest` where code checks every field (bad dates and numbers dropped, past events dropped, score clamped); `requestIdFor(url)` (sha256, so a post is saved once). **`toRequest` is now async** (`Promise<CateringRequest \| null>`): it calls String. Only Track A's code calls it. |
| `netlify/lib/finder.mts` | **New.** `runSearch(source)`: search → skip URLs already saved → extract at most 25 per run → save as "found" → write a `SearchRun` (Blobs store `runs`). `lastRuns()`, `sourcesToSearch()`. |
| `netlify/functions/search-background.mts` | Runs one source (`{source}`) or all; starts `match-background` when anything new was saved. |
| `netlify/functions/find-requests.mts` | Hourly; starts `search-background` per source that is on. Needs `URL`, which Netlify sets. |
| `netlify/functions/sources.mts` | `GET` adds each source's `note` and `lastRun`, `revenueByWeek`, `estimatedFeesCents` (Whop's published 2.7% + $0.30, labelled an estimate). `POST /api/sources` starts a run now (202). |
| `src/screens/Sources.tsx` | Source cards (searching/off, where it looks, this week, matched you, won, last run and its result or error), **Search now**, and recent finds for every business with "Sent to you / Sent to <business> / Not matched yet" and a link to the post. |
| `src/screens/Earnings.tsx` | Revenue, estimated Whop fees, after fees; the found → matched you → replied → paid funnel; revenue by week; the by-source table. |
| `netlify/lib/model.mts` | Additions only: `SearchRun`; on `SourcesResponse`, `note`, `lastRun`, `revenueByWeek`, `estimatedFeesCents`. |
| `test/extract.test.mts` | Sandbox path, the pre-check, URL ids, field checks, past events, and String's extractor with `fetch` stubbed (including its fallback). |

## Cost per run (with a key, String's published Starter prices)

10 Reddit searches (up to 250 rows, usually far fewer: ≤ $0.25), 7 Google searches (~$0.01), and at most 25 extractions (fetch $0.00025 each plus String's unpublished extraction fee). Hourly, that is up to about $6/day of Reddit rows in the worst case. Lower the schedule in `find-requests.mts` or `limit` in `string.mts` if needed.

## First live run (2026-12-12, evening)

- **Forums (10 NYC subreddits, past week):** 3 posts, 1 real request saved (r/AskNYC, "catering for a small party of 12 people"), 2 rejected.
- **Social posts (Google, x.com/Threads/Instagram/Facebook):** 9 results, all rejected: they were businesses advertising catering, not people asking.
- **The web (Google forum results):** 36 results, 25 read (the cap), 1 saved, 24 rejected (many outside NYC or not requests).
- **What we learned and fixed:**
  - Reddit rows come wrapped in `{ data: [...] }` (handled).
  - Google search: `sortBy: "date"` returns nothing, so it's not sent. With `dateRange` set, result URLs are String redirect links; `resolveLink` follows one hop to the real post URL. `displayText` ("3 days ago") gives the post's age. `searchType: "forums"` finds Facebook groups and Reddit threads.
  - The extractor is good at the yes/no and numbers but poor at text: food came back `null` or `","`, and cuisines landed in diets. `buildRequest` now keeps diets from a known list, turns the rest into the food, drops junk text, and reads food and headcount from the post when String misses them. It also drops posts String marks as outside the New York area.
- **Local dev:** the Netlify Vite plugin doesn't read `.env`, so `vite.config.ts` loads it into the functions' environment. Locally a background run happens inline (about 2 minutes for all sources); "Search now" returns after 3 s either way.

## Not paying twice

- A post String turns down is remembered (`runs` store, `rejected/<id>`) and skipped on later runs. A post String failed to read is not remembered, so it's retried. Checked live: a second social-posts run skipped all 10 posts without calling String.
- Code also drops, before paying String: caterers advertising or people hiring staff (`sellerOrHiring`), and people looking for a venue that allows outside catering (`wantsSomethingElse`). String's extractor said yes to both even when told not to.
- Links that stay String redirect links are dropped: the owner can't open them and they'd look new every run.

## Westchester (2026-12-12, late)

Our launch shop is in Ardsley, so searches now cover Westchester too: r/Westchester and r/HudsonValley (21 and 13 catering posts in the past year; r/yonkers, r/WhitePlains, r/NewRochelle, r/Scarsdale and r/Tarrytown had none), and Westchester Google searches for social posts and forums. The first run found no Westchester requests this week.

## Still to do

- Few real requests per run so far (2 of 48 posts). Worth widening the subreddits and Google queries, and running the extractor on comments.
- Stories: no route through String today.
- Source on/off is in code (`SOURCES`), not a toggle in the app.
- "Found" counts requests for every business; the per-source "matched" and "won" are for the business being viewed.

## For other tracks

- **Track B:** real finds arrive with status "found", no matches, no `sandbox` flag, and `wants` fields only when String was sure of them (often no headcount or date). `search-background` POSTs to `/.netlify/functions/match-background` after saving.
- **Evan:** the request fields are `food`, `headcount`, `eventAt`, `place`, `diets`, `budgetCents` (model.mts). Say if matching needs another.
