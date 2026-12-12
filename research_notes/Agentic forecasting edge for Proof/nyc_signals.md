# NYC public signals for next-day food-shop demand

State as of 12 Dec 2026. "Probed" means the public endpoint was queried directly that day, so lags are measured, not quoted. Predictive-value ratings are this researcher's judgment unless a study is cited; no source ranks these signals for a small NYC shop.

## Which signals are practical, and what is each one's lag and history?

### Takeaway
Do first: hourly weather as it was forecast, and a venue schedule, but only if the shop is near a venue. Station ridership is good for learning a neighborhood's normal pattern, but it arrives about 3 to 10 days late, so it cannot act as a "yesterday" signal. Most other feeds are too slow, too sparse or too weakly linked to sales.

### Cited Findings

**Ranking (value rating = inference; lag and history = cited below the table)**

| Rank | Signal | Likely value | Lag | History | Access |
|---|---|---|---|---|---|
| 1 | Hourly forecast weather (rain timing, feels-like, snow) | High | Hours | Archived forecasts: rain amount from Jan 2024, rain chance at least from Jan 2025; NWS text forecasts back to at least Dec 2019 | Easy; licence issue for commercial use |
| 2 | Concerts and sports at nearby venues | High near a venue, about zero elsewhere | Known weeks ahead | Sports schedules: good. Concerts: no free archive confirmed | Easy to medium |
| 3 | Parades, street fairs, races (already in the permit feed) | High on a few days | Daily | 2008 on, but with a gap since about Aug 2026 | Already built; needs a wider match and own snapshots |
| 4 | University and religious/cultural calendars | Medium near a campus or community | Known months ahead | Old calendars; no API found | Manual entry, about yearly |
| 5 | MTA hourly ridership by station | Medium as a baseline, low as a daily signal | 9 days at probe | 2017 on | Easy |
| 6 | Systemwide MTA daily ridership | Low to medium | About 1 day (weekdays) | Mar 2020 on | Easy |
| 7 | Full street closures for construction | Low to medium on your own block | Weekly | Current list only; permits back to 2013 | Easy; needs location matching |
| 8 | Nearby restaurant closures and openings | Low to medium, rare | 1 to 2 days | Partial: closed businesses vanish | Easy |
| 9 | Citi Bike | Low | Monthly trips; live dock status | 2013 on | Easy but large files |
| 10 | 311 | Low | 1 to 2 days | 2010 on | Easy, noisy |
| 11 | Film permits | Low | Nominally daily; stuck at Sept 2026 | 2023 on in the live table | Easy, unreliable |
| 12 | DOT pedestrian counts | Very low unless next to a sensor | Daily sensors; twice-yearly counts | 2022 on; 2007 on | Easy, poor coverage |
| 13 | Delivery-app and review-site changes | Unknown | n/a | None public found | Hard |

**Weather**
- Open-Meteo Previous Runs API: `https://previous-runs-api.open-meteo.com/v1/forecast`. The suffix `_previous_day1` gives the value predicted 24 hours before each hour. Most models start Jan 2024; GFS temperature starts Mar 2021 — [Open-Meteo](https://open-meteo.com/en/docs/previous-runs-api)
- Probed for a generic Manhattan point: `precipitation_probability_previous_day1` was empty on sampled dates through 1 Jun 2024 and filled from 15 Jan 2025 (default, GFS and NBM models). It was empty for ECMWF on every date tried. The exact start date was not pinned down — [endpoint](https://previous-runs-api.open-meteo.com/v1/forecast?latitude=40.75&longitude=-73.99&hourly=precipitation_previous_day1,precipitation_probability_previous_day1&start_date=2025-01-15&end_date=2025-01-15&timezone=America/New_York)
- Open-Meteo Single Runs API returns one complete model run via `&run=`, the cleanest match to "what did we know at 8 pm" — [Open-Meteo](https://open-meteo.com/en/docs/previous-runs-api). Probed: runs on 1 May and 1 Sep 2026 worked; runs on 15 Mar 2026 and earlier were "not available", so history is months, not years — [endpoint](https://single-runs-api.open-meteo.com/v1/forecast?latitude=40.75&longitude=-73.99&hourly=temperature_2m&run=2026-05-01T12:00&forecast_days=2&models=gfs_global)
- The Historical Forecast API is not a next-day archive. It stitches together the first few hours of each run, so it tracks actual conditions — [Open-Meteo](https://open-meteo.com/en/docs/historical-forecast-api)
- The free tier is for non-commercial use, capped at 10,000 calls a day. Previous Runs and Historical Forecast need the Professional plan or above, not Standard — [Open-Meteo pricing](https://open-meteo.com/en/pricing)
- Free alternative: the Iowa Environmental Mesonet archive of NWS forecast text for Central Park (station KNYC, model NBS), with a run time and a valid time on every row. Includes temperature, 6- and 12-hour rain chance, snow and wind. Probed: rows exist for 5 Dec in 2019, 2020, 2021, 2023 and 2026, though columns differ by year. The older GFS MOS product returned rows for Dec 2015. The server rate-limits rapid requests — [IEM](https://mesonet.agron.iastate.edu/cgi-bin/request/mos.py?station=KNYC&model=NBS&sts=2025-01-10T00:00Z&ets=2025-01-10T23:00Z&format=csv)

**MTA ridership (data.ny.gov)**
- `5wq4-mkjj`, hourly by station complex, from Jan 2025, posted weekly. Probed: updated the evening of 11 Dec ET with data through 2 Dec, so 9 days behind at posting — [dataset](https://data.ny.gov/d/5wq4-mkjj)
- Earlier years: `wujg-7c2s` (2020-2024) — [dataset](https://data.ny.gov/d/wujg-7c2s); `t69i-h2me` (13 Jan 2017 to 2019) — [dataset](https://data.ny.gov/d/t69i-h2me)
- `sayj-mze2`, daily totals for the whole system by mode, from Mar 2020. Probed: data through 10 Dec, posted 11 Dec. Published on weekdays; next-day figures may differ from official totals — [dataset](https://data.ny.gov/d/sayj-mze2)
- `gxb3-akrn`, hourly bus ridership from 2025, last updated 2 Dec 2026 — [dataset](https://data.ny.gov/d/gxb3-akrn)

**Events, parades and film (data.cityofnewyork.us)**
- `tvpp-9vvx` is described as approved events in the next month and is updated daily. Probed: 6,037 rows, nearly all Dec 2026 onward, so past events drop off. It has no approval-date or entry-date column — [dataset](https://data.cityofnewyork.us/d/tvpp-9vvx)
- `bkfu-528j`, the history, goes back to 2008 with the same columns and 2.9 million rows. Updated "as needed", last on 28 Jul 2026. Probed: 27,959 events in Aug 2026 but only 630 in Sept, 381 in Oct and 76 in Nov, so recent months are missing for now — [dataset](https://data.cityofnewyork.us/d/bkfu-528j)
- Parades are already in it: 7,249 "Parade" rows, plus street festivals, farmers markets and 885 "Athletic Race / Tour" rows. The location field lists block segments, such as "MOTT STREET between BROOME STREET and CANAL STREET" — [dataset](https://data.cityofnewyork.us/d/bkfu-528j)
- `tg4x-b46p`, film permits, includes an `enteredon` time and ZIP codes. Labelled daily and touched 11 Dec, but the probe found no permit starting after 12 Sep 2026 and none entered after 10 Sep — [dataset](https://data.cityofnewyork.us/d/tg4x-b46p)

**Concerts and sports**
- Ticketmaster Discovery API: `https://app.ticketmaster.com/discovery/v2/events`. Free key, 5,000 calls a day, 5 a second. Filters include geohash, radius and dates; status shows cancelled, postponed or rescheduled. No venue capacity field was seen, and the docs read did not say whether past events are kept — [Ticketmaster](https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/)
- Its terms bar storing event content beyond "reasonable periods" and, with exceptions, earning revenue from the API — [terms](https://developer.ticketmaster.com/support/terms-of-use/)
- MLB schedule by team and date works without a key — [endpoint](https://statsapi.mlb.com/api/v1/schedule?sportId=1&teamId=147&date=2026-06-05). Only "individual, non-commercial, non-bulk use" is allowed — [MLB notice](http://gdx.mlb.com/components/copyright.txt)
- NHL full-season team schedules also load without a key (undocumented) — [endpoint](https://api-web.nhle.com/v1/club-schedule-season/NYR/20262027)
- PredictHQ sells events with attendance figures, but past values may be model predictions rather than counts — [docs](https://docs.predicthq.com/getting-started/predicthq-data/predicted-attendance). Its own pages disagree on history: 5 years — [page](https://www.predicthq.com/compare/stubhub-vs-predicthq); 7+ years — [page](https://cf-origin.predicthq.com/events/eventful-api)

**Streets, foot traffic, restaurants, 311**
- `i6b5-j7bu`, full street closures by block, refreshed weekly. Probed: 1,937 current or upcoming rows only. A closure may apply for only part of the permitted period — [dataset](https://data.cityofnewyork.us/d/i6b5-j7bu)
- `tqtj-sjs8`, street construction permits from 2022, daily, with issue, start, end and created dates — [dataset](https://data.cityofnewyork.us/d/tqtj-sjs8). `c9sj-fmsg` covers 2013-2021 — [dataset](https://data.cityofnewyork.us/d/c9sj-fmsg)
- `ct66-47at`, 15-minute bike and pedestrian counts, updated daily — [dataset](https://data.cityofnewyork.us/d/ct66-47at). Probed the sensor list: pedestrian counters at only four places (Concrete Plant Park, Emmons Ave, High Bridge, Willis Ave), and two of those had stopped reporting by Jun 2026 — [sensors](https://data.cityofnewyork.us/d/6up2-gnw8)
- `cqsj-cfgu`, twice-yearly pedestrian counts at 114 places since 2007 — [dataset](https://data.cityofnewyork.us/d/cqsj-cfgu)
- Citi Bike trip files are monthly. November 2026 was posted 7 Dec; archives go back to 2013 — [bucket](https://s3.amazonaws.com/tripdata/). Live dock status is free but has no history — [GBFS](https://gbfs.citibikenyc.com/gbfs/gbfs.json)
- `43nn-pn8j`, restaurant inspections, daily. Probed: inspections through 10 Dec in an 11 Dec pull. It records health-department closings and re-openings, but lists only currently active restaurants and about three years of history — [dataset](https://data.cityofnewyork.us/d/43nn-pn8j)
- `fpeh-f7ci`, outdoor-dining licences, daily, with issue and expiry dates — [dataset](https://data.cityofnewyork.us/d/fpeh-f7ci). State liquor licences are in `9s3h-dpkz`, also with dates — [dataset](https://data.ny.gov/d/9s3h-dpkz)
- `erm2-nwe9`, 311 from 2020, daily. Probed on 12 Dec: 10 Dec was complete, 11 Dec barely started — [dataset](https://data.cityofnewyork.us/d/erm2-nwe9). 2010-2019 is in `76ig-c548` — [dataset](https://data.cityofnewyork.us/d/76ig-c548)

### Inferences
- Hourly weather is the cheapest gain: rain from 7 to 10 am and rain at 9 pm give the same daily maximum but mean different things for a morning shop.
- For events, use venue distance, start time and a rough size. A bare "event nearby" flag hides the difference between a block party and a full arena.
- Ridership's best use is a fixed station profile by weekday and hour, or a monthly trend check. Never feed in the actual ridership of the day being forecast.
- 311 and film permits are better used to explain a past miss than to predict one.

### Gaps
- University calendars: no feed was found. NYU and Columbia registrar pages refused automated requests; CUNY's page loaded. Enter dates by hand.
- No public archive of delivery-app rankings, fees or review-site changes was found. This was not searched in depth.
- NBA's schedule file refused automated requests. SeatGeek's official terms and past-event coverage were not confirmed.
- Subway ridership revisions after first posting were not measured.

## Google popular times, competitor hours and closures: what is available and lawful?

### Takeaway
Google has no official popular-times API. Its official Places API does give competitor hours and closure status, but the terms bar storing them or using them to train or test a model. Sellers of popular times give a typical week or a live reading, not a dated history, so none of them can support a backtest.

### Cited Findings
- The Places API has no popular-times or busyness field. `currentOpeningHours` covers the next seven days including special days; `businessStatus` shows operational, temporarily closed, permanently closed or opening soon — [Google reference](https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places)
- `businessStatus` is billed at the Pro tier and opening hours at Enterprise — [Google](https://developers.google.com/maps/documentation/places/web-service/data-fields)
- Maps Platform terms, last modified 26 Aug 2026, section 3.2.3: customers will not "export, extract, or otherwise scrape Google Maps Content for use outside the Services", will not cache except where allowed, and will not use the content "to improve machine learning and artificial intelligence models, including to train, test, validate or fine-tune the models" — [Google terms](https://cloud.google.com/maps-platform/terms)
- Place IDs may be stored indefinitely; coordinates for up to 30 days — [Google policies](https://developers.google.com/maps/documentation/places/web-service/policies)
- Google's general terms prohibit automated access that violates machine-readable instructions such as robots.txt — [Google terms](https://policies.google.com/terms)

**Providers**
- BestTime: hourly busyness for a typical week, 0-100% relative to that venue's own peak, plus a live reading. It describes its source as anonymized mobile signals. The part of the docs read shows no dated history. A forecast costs 2 credits and a live check 1 — [docs](https://documentation.besttime.app/). Its comparison page lists $0.04 a credit with a $29 monthly minimum; other listings differ — [BestTime](https://besttime.app/alternatives/placer-ai)
- SerpApi: reads Google Maps pages and returns hourly popular-times scores for a single place. Its tutorial shows no dated history — [SerpApi](https://serpapi.com/blog/gauge-business-popularities-using-google-maps/)
- Outscraper: advertises a `popular_times` field including live status, for individual searches — [Outscraper](https://outscraper.com/google-maps-api/)

**Legal state**
- Google sued SerpApi under the DMCA. The court granted SerpApi's motion to dismiss on 20 Jul 2026 — [SerpApi, a party to the case](https://serpapi.com/blog/google-v-serpapi-the-court-granted-our-motion-to-dismiss/)
- The amended complaint was also dismissed, reported 10 Nov 2026, with 21 days to amend again — [Search Engine Roundtable](https://www.seroundtable.com/google-loses-again-against-serpapi-42508.html)

### Inferences
- Those rulings concern a copyright-law theory. They do not make scraping permitted under Google's terms, and they leave contract risk open. This is not legal advice.
- Lower-risk options, in order:
  1. The shop's own sales by hour, which beat any busyness proxy.
  2. The owner noting when a named competitor is closed.
  3. City and state records: inspections, outdoor-dining and liquor licences.
  4. Official Places API used live for display only, for a few competitors, with no storage and no model input.
  5. BestTime as a one-time neighborhood profile, after checking its terms and data source.
- Because popular times describe a normal week, they mostly repeat the weekday and hour patterns already in the shop's sales.

### Gaps
- Whether BestTime's data derives in any part from Google was not confirmed, and its storage terms were not established.
- SerpApi and Outscraper prices were not confirmed from official pages.
- Whether Google amended its complaint after 10 Nov 2026 is unknown.

## Which archives allow a leakage-free backtest?

### Takeaway
Forecast weather, official schedules and dated street permits can be rebuilt fairly. The city event feed, closure list and alert feed need the product to save its own nightly copies, starting now.

### Cited Findings

| Signal | Usable as known the night before? | Why |
|---|---|---|
| NWS NBS via IEM | Yes, best long option | Each row has its run time — [IEM](https://mesonet.agron.iastate.edu/cgi-bin/request/mos.py?station=KNYC&model=NBS&sts=2025-01-10T00:00Z&ets=2025-01-10T23:00Z&format=csv) |
| Open-Meteo Previous Runs | Yes, nearly | Fixed 24-hour lead, not a fixed evening cutoff — [docs](https://open-meteo.com/en/docs/previous-runs-api) |
| Open-Meteo Single Runs | Yes, short history | Exact run; only recent months in the probe — [docs](https://open-meteo.com/en/docs/previous-runs-api) |
| Open-Meteo Historical Forecast, ERA5 | No | Tracks or reconstructs what happened — [docs](https://open-meteo.com/en/docs/historical-forecast-api) |
| MTA service alerts `7kct-peq7` | Yes, by timestamp | Each alert update is dated, from 28 Apr 2020. Probe ended 12 Aug 2026, four months behind — [dataset](https://data.ny.gov/d/7kct-peq7) |
| MTA ridership | Only if lagged | Use data at least 10 to 14 days old — [dataset](https://data.ny.gov/d/5wq4-mkjj) |
| Street construction permits | Mostly | Has created and issue dates, but status is overwritten later — [dataset](https://data.cityofnewyork.us/d/tqtj-sjs8) |
| Permitted events history | Approximately | No date showing when an event was listed — [dataset](https://data.cityofnewyork.us/d/bkfu-528j) |
| Film permits | Yes until Sept 2026 | `enteredon` date — [dataset](https://data.cityofnewyork.us/d/tg4x-b46p) |
| Restaurant inspections | Weak | Closed businesses are removed — [dataset](https://data.cityofnewyork.us/d/43nn-pn8j) |
| Street closures by block | No | Current rows only — [dataset](https://data.cityofnewyork.us/d/i6b5-j7bu) |
| Popular times | No | Typical week only — [BestTime docs](https://documentation.besttime.app/) |

### Inferences
- The product already uses Open-Meteo's daily maximum rain chance. The same input can only be replayed from somewhere between Jun 2024 and Jan 2025 in Open-Meteo. For older sales, use forecast rain amount or the NBS rain chance.
- With `_previous_day1`, late-evening hours use information from late the evening before. If the bake decision is at 8 pm, the hours after 8 pm leak slightly. Morning hours are safely conservative.
- Planned events and games are fair to use from history, but remove or flag ones cancelled on the day. Final status is hindsight.
- Save the raw response of every feed each night with a fetch time. This solves leakage for good and protects against gaps like the current one in the event history.
- Suggested test: start from weekday plus recent sales, add one signal at a time, replay night by night, and keep a signal only if it lowers error on unseen weeks.

### Gaps
- The gap between an event's approval and its appearance in the city feed is undocumented.
- IEM coverage was sampled on single dates, not checked for missing runs.

## Is there published evidence that these improve forecasts?

### Takeaway
Weather has the best evidence, though gains vary by shop. Events matter a lot on a few days and hardly move the yearly average. Foot traffic helps in one restaurant study, but no study was found testing subway ridership, Citi Bike, 311 or film permits on restaurant sales.

### Cited Findings
- **Weather, retail:** Across 673 stores, weather forecasts improved daily sales forecasts up to seven days ahead, with less gain at longer range. Weather effects reached 23.1% of daily sales by store location and 40.7% by sales theme. These are maximum effects, not error reductions — [Badorf and Hoberg 2020](https://ideas.repec.org/a/eee/joreco/v52y2020ics0969698919303236.html) (abstract only)
- **Restaurant, full model:** At one German fast-food outlet with over 5 years of hourly sales, a model using sales history, promotions, weather, holidays and events cut RMSE by 22-33% and mean absolute error by 19-31% against managers' forecasts. That is the whole model against people, not the gain from outside signals. Weather was the top external category — [Groene and Zakharov](https://link.springer.com/article/10.1007/s44163-023-00097-x)
- **Events, same study:** Local events had low importance overall because they touched only 6 of 364 days. The authors still kept them, since a visible miss on a peak day costs managers' trust — [Groene and Zakharov](https://link.springer.com/article/10.1007/s44163-023-00097-x)
- **Sports:** One Charlotte restaurant saw revenue 58.6% higher on NFL home-game days and 18.4% higher the day before. NBA home games brought no increase. Working paper, one firm — [Depken and Fore 2016](https://belkcollegeofbusiness.charlotte.edu/economic-working-papers/wp-content/uploads/sites/850/2012/10/wp2016-016.pdf)
- **Foot traffic:** Across 34 units of two UK chains, a model with footfall beat one using past sales only, and the link was stronger for fast food than family restaurants. Manuscript; seen through search extracts because the full text was blocked — [UCL manuscript](https://discovery-pp.ucl.ac.uk/10128277/1/CEUS_Manuscript_submitted30092020-upload.pdf)
- **Daily customers:** At a university restaurant, the strongest inputs were the previous day's count, smoothed history, holidays, weekday and weather — [Shah et al. 2025](https://www.aimspress.com/article/doi/10.3934/aci.2025011?viewType=HTML)
- **Vendor claims, treat with caution:** PredictHQ reports up to 35% better restaurant forecasts for one customer — [PredictHQ](https://www.predicthq.com/blog/event-impact-analysis-a-data-driven-approach-to-restaurant-forecasting)

### Inferences
- Expect most accuracy to come from the shop's own sales history, weekday and holidays. Outside signals should earn their place on unusual days.
- The NFL versus NBA result shows event effects are shop-specific. Learn the effect of each venue from the shop's own sales rather than using a standard uplift.
- Judge event signals on event days separately; a yearly average will hide both gains and harm.
- Studies that use observed same-day weather or footfall overstate what is achievable the night before.

### Gaps
- No NYC-specific study was found, and none isolating the gain from each signal for a small independent shop.
- It was not confirmed whether the UCL study used same-day footfall, which would not be known in advance.
