# Sponsor-platform capabilities and existing demand-forecasting products

State as of 12 December 2026. Vendor claims are labelled "vendor claim"; documented platform behaviour comes from official docs. Nothing was signed up for or run, so no platform behaviour here was tested.

## 1. String (usestring.ai): what does it offer an agent?

### Takeaway
String is far more than the plain `fetch` the app uses now. The best fits are Google Maps popular times, Eventbrite events, schema-based extraction from messy venue pages, and search with a date range. Composer is useful for a standing events feed, but it needs approvals and has no webhooks.

### Cited Findings

**Search**
- `POST /v1/search` covers Google, DuckDuckGo and Brave, with locale controls. Google also supports `page`, `dateRange` (past hour, day, week, month, year or a date range) and `sortBy: "date"`. — [String Search](https://docs.usestring.ai/search)
- `zeroResults: true` marks a genuinely empty answer. Local businesses come back in a separate `places` array. `engine: "google_ai_mode"` returns a generated answer plus the pages it cites. — [String Search](https://docs.usestring.ai/search)
- Google result URLs are String redirect links that work for 6 hours, so store the final address (`x-final-url`) as evidence, not the result URL. — [String Search](https://docs.usestring.ai/search)

**Structured extraction (`jsonSchema` on `/v1/fetch`)**
- Pass a JSON Schema and the response body becomes the extracted object. Limits: depth 10, 200 keys, 50 KB schema. — [Structured extraction](https://docs.usestring.ai/fetch/structured-extraction)
- If a required field is missing, the call returns a fallback envelope with `extracted: false` and a `reason` (`schema_mismatch`, `unparseable_output`, `llm_error`, `body_too_large`, `empty_body`). The docs say which are worth retrying. — [Structured extraction](https://docs.usestring.ai/fetch/structured-extraction)
- Extraction adds a variable fee on top of the fetch rate, charged even on `schema_mismatch`. The amount is not published as a fixed number. — [Pricing](https://docs.usestring.ai/get-started/pricing)

**Browser actions**
- `actions` takes 1 to 50 steps: navigate, click, write, press, hover, scroll, selectOption, wait, screenshot (one per request), waitForResponse, waitForNetworkIdle. Each step can set `onError: "continue"`. — [Browser actions](https://docs.usestring.ai/fetch/browser-actions)
- `waitForResponse` with `asResult: true` returns the body of a matching XHR, which gives clean JSON from a dynamic venue calendar. — [Browser actions](https://docs.usestring.ai/fetch/browser-actions)
- A separate String Browser product offers Playwright sessions, shareable live view and user takeover. — [Docs index](https://docs.usestring.ai/llms.txt)

**Ready-made site integrations (most relevant to this app)**
- Google Maps `place` with `popularTimes: true` returns hourly typical busyness per weekday (`typicalPct`, 0-100 against the place's own busiest hour), plus live busyness and typical visit duration. It costs one more request per place and exists only where Google shows the panel. — [Google Maps integration](https://docs.usestring.ai/sites/googlemaps)
- Eventbrite returns an organizer's upcoming events with dates, venues and ticket prices. It is organizer-based, not "events near me". Yelp and Instagram integrations also exist. — [Site integrations](https://docs.usestring.ai/sites)

**Composer feeds**
- `POST /v1/builds` takes a plain-English dataset request. Composer researches the source, drafts a schema, stops at approval "gates", then publishes a scheduled feed. — [Composer overview](https://docs.usestring.ai/composer/overview)
- Gates include `schema_review`, `source_picker` and `publish_review`. `approve` must be sent explicitly. — [Gates](https://docs.usestring.ai/composer/gates)
- Limits: hourly refresh at most, no webhooks, 10 builds in progress by default, no cost estimate up front, and a stop-and-ask before a build passes $15. — [Composer limits](https://docs.usestring.ai/composer/limits)
- Feed files are listed at `GET /v1/feeds/{feed}/data` with `updated_after`; default exports are gzipped JSONL. Composer needs its own API key. — [Feed data](https://docs.usestring.ai/composer/feeds), [Overview](https://docs.usestring.ai/composer/overview)

**MCP server**
- `https://mcp.usestring.ai` lists nine tools with a key or sign-in: fetch, interact, request, search, three sitemap tools, balance and product help. Without a key it lists three. Site integrations are at `https://mcp.usestring.ai/integration`. — [MCP overview](https://docs.usestring.ai/mcp/overview)
- Auth is OAuth or `Authorization: Bearer <key>`. The server keeps no session. Read-only access must be enforced by the client; there is no read-only scope. — [MCP v3](https://docs.usestring.ai/mcp/v3)

**Price and reliability**
- Starter rates per 1,000: plain fetch $0.25, browser fetch $1.20, premium-proxy browser fetch $4.80, search $1.20. Plans start at $19/month, credited to balance. Pay-as-you-go top-ups start at $5. — [Pricing](https://docs.usestring.ai/get-started/pricing)
- A destination 404 inside a String 200 is billed, so checking both statuses is right. — [Pricing](https://docs.usestring.ai/get-started/pricing)
- Vendor claim: 99.8% success (499/500) on 100 bot-protected sites, 20 November 2026. This is String's own benchmark. — [usestring.ai](https://usestring.ai)

### Inferences
- The app now sends String only open JSON endpoints and one school calendar page, which barely uses String. Judges for a String track would likely value hard targets: venue calendars, popular times and competitor closures.
- Best demo: the agent finds an unfamiliar event by dated search, extracts `{name, start, end, venue, expected_attendance, source_url}` by schema, then cites the page in the text message.
- A small nightly run (10 searches and 30 browser fetches) costs about $0.05 at Starter rates, before extraction fees.
- The README line "String's fetch API has no webhooks" holds for fetch and Composer. String Browser does have signed webhooks, for usage alerts and file events only ([docs](https://docs.usestring.ai/string-browser/webhooks)).

### Gaps
- Extraction fee per page is not published.
- Popular times coverage for any particular NYC shop was not tested.

## 2. Netlify in late 2026: what matters for a nightly agent run?

### Takeaway
The current nightly job is a scheduled function, which has a hard 30-second limit. An agent loop needs a background function (15 minutes) or Async Workloads (durable steps). AI Gateway removes the need for a Claude key but drops request headers, so beta Claude features will not work through it.

### Cited Findings

**Execution limits**
- Synchronous 60 seconds, scheduled 30 seconds, background 15 minutes. These cannot be changed. Default memory is 1024 MB; background payload limit is 256 KB. — [Function configuration](https://docs.netlify.com/build/functions/configuration/)
- Background functions are set with `background: true`, return 202 at once, and retry after one minute then two minutes on error. They need a credit-based plan, Free included. — [Background functions](https://docs.netlify.com/build/functions/background-functions/)
- Scheduled functions use UTC cron and do not take POST payloads. — [Scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/)

**Async Workloads (durable workflows)**
- An extension available on any plan, giving durable execution, retries, event triggers, multi-step workflows and sleeping. It runs on the site's own functions and blobs, billed as normal usage. — [Async Workloads](https://docs.netlify.com/build/async-workloads/overview/)
- `step.run(id, fn)` results persist, so finished steps are not repeated on retry. `step.sleep(id, "1 day")` pauses a workflow. — [Multi-step workloads](https://docs.netlify.com/build/async-workloads/multi-step-workloads/)
- The documented step methods seen were `step.run` and `step.sleep`; no "wait for external event" step was found. — [Writing workloads](https://docs.netlify.com/build/async-workloads/writing-workloads/)

**AI Gateway**
- Netlify injects keys and base URLs for Anthropic, OpenAI, Gemini, OpenRouter and TypeSafe, so `new Anthropic()` works with no key. Setting your own key turns this off for that provider. — [AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/)
- Supported Claude models include `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` and `claude-fable-5-2`. — [AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/)
- Limits: needs one prior production deploy, 200k-token input, 5-minute prompt cache only, no batch inference, and request headers are not passed through. — [AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/)
- Rate limits in credits per minute: Free 90, Personal 450, Pro 1,800. — [AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/)

**Database, Server and Agent Runners**
- Netlify Database is managed Postgres with automatic migrations and a copy-of-production branch for each deploy preview. Credit-based plans only; storage is currently free, compute and bandwidth are charged. — [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/)
- Netlify Server (long-lived process, WebSockets) is in Early Access, with general availability dated 7 January 2027. — [Netlify Server](https://docs.netlify.com/build/server/)
- Agent Runners are coding agents (Claude Code, Codex, Antigravity, Meta Muse, OpenCode) that change your site from the dashboard. They are not a runtime for your app's own agent. — [Agent Runners](https://docs.netlify.com/build/build-with-ai/agent-runners/overview/)

**Pricing**
- Free is 300 credits/month with a hard limit; all projects pause when it runs out. Personal is 1,000 credits; Pro starts at 3,000. — [How credits work](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/)
- Personal is $9/month and Pro starts at $20/month. — [Netlify pricing](https://www.netlify.com/pricing/)
- Rates: 15 credits per production deploy, 0 per preview deploy, 10 per GB-hour of compute, 180 per $1 of AI usage, 20 per GB of bandwidth, 2 per 10,000 requests. — [How credits work](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/)

### Inferences
- Simplest correct shape: the scheduled function only starts a background function or sends a workload event. Async Workloads is the stronger Netlify-track story, with one step each for gather, forecast, check and send.
- For approval by text, the Twilio webhook can send a new workload event, since no wait-for-event step was found.
- Rough cost: 40,000 input and 3,000 output tokens on Opus 5.5 is about $0.22, or 40 credits a night. The Free plan would run out in about a week. The same run on Haiku 5.5 is about $0.006, or 1 credit.
- Twenty production deploys use the whole Free allowance. Use preview deploys while building; note that scheduled functions only run on the published deploy, per the project README.
- Blobs suffice for the latest sheet. Forecast-versus-actual history is relational and suits Netlify Database.

### Gaps
- No hackathon track rules were found, so what Netlify judges reward is unknown.

## 3. Who is "Peri"?

### Takeaway
Not established. The best candidate is Peri at peri.so, a New York talent-matching startup, but no page was found linking it to this hackathon or to a sponsor track. Ask the organizers before building anything for this track.

### Cited Findings
- peri.so describes itself as "A private talent ecosystem". Its terms call Peri "a private talent network", and are governed by New York law. — [peri.so](https://peri.so)
- The same public site has customer-facing text about roles, matched candidates, a brief that "drives the matching", and asking a candidate's agent questions. — [peri.so](https://peri.so)
- A PitchBook listing, seen only as a search summary because the page blocked fetching, shows Peri in New York, in business/productivity and workflow software, with a seed round dated June 2026 and 2048 Ventures as investor. — [PitchBook](https://pitchbook.com/profiles/company/1421577-10)
- Other similarly named companies exist, including Peris.ai (Indonesian cybersecurity). — [Dealroom](https://app.dealroom.co/companies/peris_ai)

### Inferences
- The case for peri.so is circumstantial: New York base, recent funding, AI-agent product, and a recruiting motive to sponsor a hackathon. That is plausible, not proof.
- If it is peri.so, no public developer API was found, so the track may be about recruiting or a theme rather than an integration.

### Gaps
- Searches for a hackathon listing String, Peri, Netlify and Whop together found nothing.
- The link between the PitchBook entry and peri.so came from a search summary and was not confirmed on the page itself.

## 4. Whop: selling a monthly subscription, APIs and webhooks

### Takeaway
Whop can sell the subscription with one API call that returns a hosted checkout link. A signed `membership.activated` webhook turns the shop on. Build in the sandbox, which is fully separate from production.

### Cited Findings
- `checkoutConfigurations.create` with an inline `variant` returns a hosted `purchase_url`. Needs `@whop/sdk` 2.7.0 or later. — [Quickstart](https://docs.whop.com/developer/quickstart.md)
- The checkout reference includes `renewal_price` (charged every `billing_period`), `billing_period` and `trial_period_days`. — [Create checkout configuration](https://docs.whop.com/api-reference/checkout-configurations/create-checkout-configuration.md)
- Checkout can be a link or an element embedded in your own site. — [Accept payments](https://docs.whop.com/developer/guides/accept-payments.md)
- Checkout creates a "membership", which tracks access, billing status and renewal. The API can pause, resume, cancel, extend and change it. — [Memberships](https://docs.whop.com/developer/guides/memberships.md)
- Relevant webhook events: `membership.activated`, `membership.updated`, `membership.trial_ending_soon`, `payment.succeeded`, `payment.failed`, `payment.requires_action`. Loss of access arrives as `membership.updated`. — [Webhooks](https://docs.whop.com/developer/guides/webhooks.md), [Memberships](https://docs.whop.com/developer/guides/memberships.md)
- Webhooks follow the Standard Webhooks signing spec. Reply 2xx within 5 seconds. Delivery is at least once, so drop repeats by `webhook-id`. Retries run about 3 days. — [Webhooks](https://docs.whop.com/developer/guides/webhooks.md)
- The sandbox shares no accounts, keys, products or webhooks with production, and the keys look identical. Whop's MCP server and CLI act on production only. — [Quickstart](https://docs.whop.com/developer/quickstart.md)
- Whop can also host apps and run them on a schedule, at most every 15 minutes per installation. — [Scheduled runs](https://docs.whop.com/developer/guides/scheduled-runs.md)
- Fees: 2.7% + $0.30 per domestic card payment; optional add-ons include billing automation at 0.5%. — [Whop fees](https://docs.whop.com/fees.md)
- Some third-party reviews still report an extra 3% platform fee, and others say it was removed in 2026. The parts of Whop's official fee page read here showed no such fee. — [Dodo Payments](https://dodopayments.com/blogs/whop-fees-explained), contradicted by [Checkout Page](https://checkoutpage.com/blog/whop-fees)

### Inferences
- On a $49/month plan, card fees are about $1.62, or $1.87 with the 0.5% billing add-on.
- Minimum build: one checkout link, one webhook function, and a membership-to-phone-number record. Keeping Netlify as host avoids splitting the app across two platforms.

### Gaps
- Whether the 0.5% billing add-on is required for ordinary subscriptions is not clear; the page says "when enabled".

## 5. How should a production agent be built here?

### Takeaway
Keep the arithmetic in code and let Claude do the judgement: which events matter, and why. Give it a few strict tools, require a structured result with a source for each claim, score it nightly against real sales, and let the owner approve or correct by text.

### Cited Findings

**Models (current official names and prices per million tokens, input/output)**
- `claude-opus-5-5` $4/$20, `claude-sonnet-5-5` $2/$10, `claude-haiku-5-5` from $0.10/$0.50, `claude-fable-5-2` $8/$40. — [Models overview](https://platform.claude.com/docs/en/models/overview.md)

**Tool use and structured outputs**
- Claude decides when to call tools you define (your app runs them) or server tools that Anthropic runs, such as web search. — [Tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)
- JSON outputs fix the shape of the answer; `strict: true` guarantees tool inputs match their schema. Both are stable, and they work together. — [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Numeric limits such as `minimum` and `maximum` are not enforced by the schema on the server. The SDK strips them and can check them on the response, so a "bake +400%" must be caught in code. — [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

**Tracing**
- The Claude SDK and API can emit OpenTelemetry spans for requests and tool use. This is in beta. — [OpenTelemetry](https://platform.claude.com/docs/en/manage-claude/opentelemetry)

**Evals**
- Anthropic's guidance is specific, measurable success criteria, comparison with a baseline, edge cases, and a held-out test set. — [Define success and build evals](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests)

**Human approval and scheduling**
- Claude Managed Agents (beta) offer an `always_ask` policy in which each call waits for approval. — [Permission policies](https://platform.claude.com/docs/en/managed-agents/permission-policies)
- Managed Agents can also run on a cron schedule with a named timezone, such as America/New_York. — [Scheduled deployments](https://platform.claude.com/docs/en/managed-agents/scheduled-deployments)
- Anyone texting US numbers from an application over a standard 10-digit number must register for A2P 10DLC, hobbyists included. There is a sole-proprietor route, and toll-free numbers sit outside this system. — [Twilio A2P 10DLC](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc)

### Inferences
- **Suggested flow:** schedule starts a durable workflow; gather known signals in parallel; code computes a baseline (same weekday, recent weeks); Claude investigates only what is unusual, using String tools; it returns adjustments with reasons, confidence and source URLs; code clamps the numbers; the sheet goes out by text.
- **Approval by text:** the owner replies "OK", "LESS" or "SOLD OUT 2PM". Save the reply as both an approval and a training label. No reply should mean the plain baseline, clearly marked.
- **Evals worth showing:** replay past days using only information available the night before, and compare error against "same as last week". Also test failure cases: a source is down, an event is cancelled, a page contains hostile instructions.
- **Untrusted pages:** web text should never trigger a text message or a saved change directly. Keep sending and saving outside the model's tools.
- **Messages API or Managed Agents:** the Messages API with your own loop keeps the app on Netlify and works with AI Gateway. Managed Agents would host the loop and schedule at Anthropic, which weakens the Netlify story. Beta features need request headers, which AI Gateway drops; use a direct Claude key if one is needed.
- **The biggest gap is data, not AI.** The app has no sales history and says so in its own output ("No sales history yet, so no bake amount"). Without sales data it is a signal digest, not a forecast.

### Gaps
- No accuracy figure can be claimed until there is real or openly labelled synthetic sales data.
- Twilio's page gave no registration timeline; check this before a live demo.

## 6. Competitors, and does the novelty claim hold?

### Takeaway
No. "Small shops never get forecasting and nobody combines these signals" is false. Lineup.ai sells item-level forecasts using weather, events, traffic and holidays for $79 per location per month. Square AI and Foodforecast also overlap. A narrower claim is defensible.

### Cited Findings

All product descriptions below are vendor claims unless noted.

| Product | Signals advertised | Price found | Small shops? |
| --- | --- | --- | --- |
| [Lineup.ai](https://www.lineup.ai/pricing) | Sales, weather, events, traffic, holidays; item-level | $79/location/month forecasts only; $149 with scheduling | Yes; described as focused on [small and medium restaurants](https://www.predicthq.com/customers/lineup) |
| [ClearCOGS](https://www.clearcogs.com) | Sales, seasonality, weather, local events, promotions, menu mix; daily prep sheets by item | Not published | Mostly brands and franchises; lists Manhattan Bagel |
| [Foodforecast](https://foodforecast.com/en/bakeries) | Sales, weather, vacations, events, returns; bakery-specific | Not published | Says it suits small bakeries with a few branches |
| [5-Out](https://www.5out.io) | Sales and labor on its own site; weather and events per [third-party listings](https://aiindigo.com/tool/5-out) | Not on its site; listings conflict | Independent owners appear in testimonials |
| [PreciTaste](https://pos.toasttab.com/partners/directory/precitaste) | Sales, weather, traffic, events (search summary) | Not found | Dunkin' franchisee example; kitchen automation |
| [Tenzo](https://pos.toasttab.com/partners/directory/tenzo) | Sales forecasting; weather and events not confirmed | From $75/month; average $175-250 per location (search summary) | Restaurants, bars and cafes |
| [Lavu](https://lavu.com/ai-for-bakery-restaurants/) | Sales, weather, holidays, local events, in a marketing article for bakeries | Part of a subscription; no figure | Bakeries on Lavu's till system |
| [PredictHQ](https://www.predicthq.com/pricing) | Event data in 19 categories; a supplier, not a shop tool | Not published; free trial | No small-business plan mentioned |

**Till systems that small shops already use**
- Square added local weather, events, news and reviews to Square AI in October 2025, and says it supports inventory and staffing recommendations. It answers questions; the release does not describe a nightly bake quantity. — [Square press release](https://squareup.com/us/en/press/square-releases-ai)
- Square's current AI page, under the name Squaremates, describes forecasting inventory needs from sales and stock, and bringing things up "without being asked". It does not mention weather. — [Square AI](https://squareup.com/us/en/ai)
- Toast's October 2026 release reportedly includes configurable agents that forecast how much of each item to prep before the kitchen starts. Weather and event inputs were not mentioned. Toast's site blocked direct reading, so this is from a search summary. — [Toast fall release](https://pos.toasttab.com/news/toast-fall-release-2026)

**Evidence on results**
- Vendor case study: Lineup with PredictHQ data was 35% more accurate than a four-week rolling average across five Chicago restaurants near an arena, over four weeks. A small sample, near a venue. — [PredictHQ](https://www.predicthq.com/customers/lineup)
- Blue Bottle's custom system covers 100+ cafes, lets managers override forecasts, and reported an 8% gain in pastry ordering accuracy in the first month. — [Provectus](https://provectus.com/case-studies/blue-bottle-coffee-demand-forecasting/)
- ClearCOGS claims a 55% average waste reduction, and Foodforecast customers report 10-35% less waste. Neither is independently verified. — [ClearCOGS](https://www.clearcogs.com), [Foodforecast](https://foodforecast.com/en/bakeries)

### Inferences
- **What is not new:** AI forecasting, weather plus events, item-level prep sheets, small-business pricing.
- **What still looks different, based on what was found:**
  - NYC-specific sources: street event permits, subway service changes at the shop's own stops, and the public school calendar. No vendor page read here named subway alerts or street permits.
  - Delivery by text with no dashboard or till integration. No ready-made tool texting a daily bake number was found.
  - A cited source for every adjustment, and learning from the owner's one-word reply.
- **Safer pitch line:** "Forecasting tools exist, but they start around $79 a month per location and expect a connected till. Proof texts a corner shop tomorrow's plan, explains why, and cites the NYC sources behind it."
- Pricing above $79/month would be hard to defend against Lineup.ai.
- Square AI is the most serious threat, since many small shops may already have it at hand.

### Gaps
- Absence of evidence is limited: only a few searches covered text-message tools, so say "we found none", not "none exist".
- No source was found on how many small NYC food shops use forecasting today, so "never" has no support either way.
- "Expect a connected till" is inferred from the sales-history inputs these vendors list; manual upload options were not checked for each one.
- Prices for ClearCOGS, PreciTaste, Foodforecast, 5-Out and PredictHQ were not published on the pages read.
