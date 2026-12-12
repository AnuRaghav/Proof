# Agentic and auto-research techniques for finding forecasting signals and models

State as of 12 December 2026. Labels: **[author]** = claimed by the system's own authors or vendor; **[independent]** = reported by people who did not build the system; **[own test]** = calculation run for these notes. **[snippet]** = seen only in a search result or abstract, full text not read.

## What are the notable self-improving experiment loops, how do they work, and what is independently supported?

### Takeaway
The loop itself is real and simple: an LLM edits one file, a fixed script scores it, improvements are kept, everything is logged. Independent evidence supports "LLM plus a good scorer finds improvements", but not the claim that elaborate evolutionary machinery beats simple repeated sampling; the scorer and the search space matter more.

### Cited Findings

**Karpathy's autoresearch (March 2026)**
- The agent modifies the code, trains for 5 minutes, checks the result, keeps or discards, and repeats. The agent edits only `train.py`; the human writes `program.md`; `prepare.py` is fixed. About 12 experiments an hour and about 100 overnight. Needs one NVIDIA GPU (tested on H100) because the task is LLM training — [README](https://github.com/karpathy/autoresearch)
- Rules: commit each attempt, log it to `results.tsv` as keep/discard/crash, keep only strict improvements, otherwise reset; no new dependencies; prefer simpler code for similar scores; kill runs over 10 minutes — [program.md](https://raw.githubusercontent.com/karpathy/autoresearch/master/program.md)
- The README suggests running the agent with permission prompts disabled, so containment is left to the user — [README](https://github.com/karpathy/autoresearch)
- **[author]** 700 experiments in two days, 20 kept optimisations, 11% faster training when applied to a larger model. **[user report, not audited]** Shopify's CEO reported 37 experiments overnight and a 19% gain on an internal model. Critics called it a rediscovery of AutoML — [Fortune](https://www.fortune.com/2026/03/17/andrej-karpathy-loop-autonomous-ai-agents-future/)

**The closest match to our problem: autoresearch applied to a forecasting rule (Shin, 2026)**
- Uses a written contract (`program.md`), an immutable evaluator, one editable script and a full audit log, with Claude Code (Opus 4.6). Task: combine 23 professional forecasters' euro-area GDP forecasts. Search sample 1999Q3–2016Q4; a 2017Q1–2025Q4 holdout was built after the search and kept out of the agent's workspace — [Shin, arXiv 2603.17381v3](https://arxiv.org/html/2603.17381v3)
- Three runs of about 200 experiments each. Error relative to a simple average (below 1 is better) — [same paper](https://arxiv.org/html/2603.17381v3):

| Run | Experiments | Kept | Search sample | Untouched holdout |
|---|---|---|---|---|
| 1 | 232 | 42 | 0.858 | 0.945 |
| 2 | 228 | 61 | 0.510 | 0.811 |
| 3 | 201 | 46 | 0.808 | **1.089 (worse than baseline)** |

- Run 2's holdout gain came mostly from a bias-correction step. The author calls the significance tests low-power and descriptive, and notes the LLM may have background knowledge of the holdout period — [same paper](https://arxiv.org/html/2603.17381v3)
- A later version is a Philadelphia Fed working paper — [WP 26-41](https://www.philadelphiafed.org/-/media/FRBP/Assets/working-papers/2026/wp26-41.pdf) [snippet]

**AlphaEvolve and open versions**
- **[author]** Google DeepMind's evolutionary coding agent found a scheduling heuristic for its data centres and a 48-multiplication method for 4x4 complex matrices — [DeepMind blog](https://deepmind.google/blog/alphaevolve-a-gemini-powered-coding-agent-for-designing-advanced-algorithms/). The scheduler was reported to free 0.7% of Google's compute — [MIT Technology Review](https://www.technologyreview.com/2025/05/14/1116438/) [snippet]. No independent audit of the 0.7% figure was found.
- **[author]** CodeEvolve (open source) says it matches or beats AlphaEvolve's published results on 5 of 9 problems — [arXiv 2510.14150](https://arxiv.org/pdf/2510.14150v4) [snippet]
- **[independent]** "Simple Baselines are Competitive with Code Evolution" tested plain repeated LLM sampling and a simple sequential variant. The sequential variant matched or beat ShinkaEvolve on 6 of 9 maths problems and AIDE on 6 of 10 Kaggle competitions; plain sampling managed 4 of 9 and 3 of 10. Changing the search space helped more than changing the search method — [Gideoni, Risi & Gal, arXiv 2602.16805](https://arxiv.org/html/2602.16805v1)
- In the same study every automated agent-design method lost more than 10% from validation to test, because noisy validation sets of about 100 questions rewarded lucky candidates — [same paper](https://arxiv.org/html/2602.16805v1)

**AI Scientist (Sakana)**
- **[author]** The pipeline paper appeared in Nature in March 2026. Sakana itself says the system still produces naive or underdeveloped ideas — [Sakana](https://sakana.ai/ai-scientist-nature/) [snippet]
- **[independent]** An evaluation of the original version found 42% of experiments failed from coding errors, others gave flawed or misleading results, some papers contained hallucinated numbers, and known ideas were labelled novel. Cost was $6–15 per paper — [Beel et al., arXiv 2502.14297](https://arxiv.org/abs/2502.14297). It does not evaluate v2.

**Kaggle-style agents (AIDE, AIRA)**
- AIDE searches a tree of candidate solutions — [arXiv 2502.13138](https://arxiv.org/html/2502.13138v1) [snippet]. Meta's AIRA work found that picking the final solution by test instead of validation score would raise the medal rate by 9–13 points, i.e. the search was selecting the wrong winners — [arXiv 2507.02554](https://arxiv.org/html/2507.02554v2) [snippet]
- **[author]** AIRA2 fixes this by separating three jobs: 80% of labels for training, 10% for guiding the search, 10% used only to pick the final winner. Agents never report their own metrics; an outside process scores them. The authors credit this with 13 percentile points at 24 hours, though the text and Table 1 disagree on the exact size — [arXiv 2603.26499](https://arxiv.org/html/2603.26499)
- AIRA2 attributes most earlier "overfitting" to evaluation noise and buggy scoring, not memorisation. It used 8 H200 GPUs for up to 72 hours — [same paper](https://arxiv.org/html/2603.26499)

**Time-series-specific agents**
- **[author]** SEA-TS evolves forecasting code over up to 500 iterations per task and reports about 40% lower error than TimeMixer on a public solar dataset. It warns that agents write code that leaks future data without any runtime error (e.g. rolling averages with no time shift), and adds an LLM code reviewer to catch it. It gives no leakage rate — [arXiv 2603.04873](https://arxiv.org/html/2603.04873v2)
- **[author]** TimeSeriesScientist reports 10.4% lower error than statistical baselines on average — [arXiv 2510.01538](https://arxiv.org/pdf/2510.01538v1) [snippet]

### Inferences
- The useful part for a small team is the contract: one editable file, a locked scorer, a full log and a holdout the agent cannot read. An evolutionary framework is not needed first.
- For a small tabular forecast, compute is trivial. The scarce resource is honest evaluation data, not GPU time.
- Shin's third run is the best single warning available: roughly 200 logged, rule-following experiments still shipped something worse than a simple average.

### Gaps
- No peer-reviewed replication of Karpathy's own gains was found.
- No independent evaluation of SEA-TS, AIRA2 or AI Scientist-v2 was found.
- No study of these loops on small-shop sales was found.

## What evidence is there for LLM-driven feature engineering, signal discovery and event search, and where do LLMs fail at numeric forecasting?

### Takeaway
LLMs help most at turning messy text into structured event features, filtered for relevance. Gains from LLM-invented tabular features are small and sometimes negative, and LLMs should not produce the numbers themselves. In the closest small-bakery study, weather and holidays did not help at all.

### Cited Findings

**Feature engineering**
- **[author]** CAAFE (2023): an LLM writes feature code from a dataset description; improved 11 of 14 datasets, mean ROC AUC 0.798 to 0.822 — [arXiv 2305.03403](https://arxiv.org/abs/2305.03403)
- **[independent of CAAFE's method claim, though from an overlapping research group]** Across 27 datasets, LLM-chosen features averaged −0.507% (GPT-4o-mini, better on 10 of 27) and −1.161% (Gemini 1.5 Flash, 6 of 27) versus no feature engineering. The non-LLM tool OpenFE averaged +0.638% (21 of 27). LLMs overuse simple operators such as multiply and divide. These are older models — [Küken, Purucker & Hutter, arXiv 2410.17787](https://arxiv.org/html/2410.17787v2)
- **[independent benchmark]** LATTEArena (June 2026) compared 24 configurations from 15 LLM methods on 16 datasets. Best average classification test gains were about 0.7–0.9%; regression gains under AutoML about 0.1% at best. Validation gains were much larger than test gains. Elaborate search cost about 10 times the tokens of simple prompting — [arXiv 2606.09004](https://arxiv.org/html/2606.09004)
- LATTEArena still finds the best LLM method beats the traditional tools it tested (Autofeat, GRFG), and recommends never skipping the feature selector and using best-of-N sampling on small datasets — [same paper](https://arxiv.org/html/2606.09004)
- **[author]** LLM-FE, an evolutionary successor, claims consistent wins over earlier methods — [arXiv 2503.14434](https://arxiv.org/html/2503.14434v3) [snippet]

**Events and text as forecast inputs**
- **[author]** "From News to Forecast" used LLM agents to select news for a fine-tuned LLaMA 2 7B. Electricity demand RMSE: 337 with numbers only, **408 with unfiltered news**, 280 with agent-filtered news. MAPE barely moved (5.27% to 5.15%). Filtering was what made news useful — [arXiv 2409.17515](https://arxiv.org/html/2409.17515v2)
- **[author]** EventCast (e-commerce) has an LLM summarise upcoming campaigns and holidays, while a separate numeric model forecasts. Versus the best industrial baseline: MAE 6.65% lower overall and 44.9% lower in event periods. Its events come from an internal calendar, not web search. The paper does not describe leakage controls, and its abstract figures do not match its table — [arXiv 2602.07695](https://arxiv.org/html/2602.07695v2)
- **[author]** Amazon's LLMForecaster adjusted an existing demand model using product text and reported statistically significant gains for holiday-driven products — [arXiv 2412.02525](https://arxiv.org/html/2412.02525v1) [snippet]

**Weather and holidays in shops**
- **[independent, unreviewed master's thesis]** One organic bakery in Linz, 48 products, January 2022–June 2025, one-day-ahead rolling backtest. Error (WAPE): best foundation model 0.24, **four-week median 0.25**, ETS 0.26, Prophet 0.27. Adding weather and holiday inputs to Prophet slightly *worsened* accuracy — [Linz thesis](https://www.dke.uni-linz.ac.at/rest/dke_web_res/publications/theses/MT2604/MT2604_copy.pdf). It assumed perfect knowledge of the weather and used only linear weather terms, as the thesis states.
- **[independent, peer-reviewed]** Across 673 retail stores, weather forecasts improved sales accuracy up to seven days ahead, with effects up to 23.1% on daily sales depending on location — [Badorf & Hoberg 2020](https://ideas.repec.org/a/eee/joreco/v52y2020ics0969698919303236.html) [snippet]. This conflicts with the Linz result; scale, location and product mix differ.

**Where LLMs fail on numbers**
- **[independent]** Removing or replacing the LLM inside popular "LLM for time series" models gave the same or better accuracy at far lower cost — [Tan et al., NeurIPS 2024](https://proceedings.neurips.cc/paper_files/paper/2024/hash/6ed5bf446f59e2c6646d23058c86424b-Abstract.html) [snippet]. A later paper disputes the ablation design — [arXiv 2504.08818](https://arxiv.org/html/2504.08818v1) [snippet]
- **[author, Nexus, May 2026]** Asked directly to forecast housing inventory, Claude Sonnet 4.5 had 16.6% error against 3.9% for TimesFM-2.5, a purpose-built forecaster. An agent that split the task into steps reached 3.3%. Results were mixed on stocks and based on single runs — [arXiv 2605.14389](https://arxiv.org/html/2605.14389v1)

**Pretrained numeric forecasters**
- **[company report]** Decathlon found Chronos-2 with no training matched or beat its trained production baseline — [AWS blog](https://aws.amazon.com/blogs/machine-learning/how-decathlon-runs-demand-forecasting-at-scale-with-chronos-2/) [snippet]
- **[independent, small study]** TabPFN-TS used outside inputs better than Chronos-2 at short horizons; both struggled with very short history (24 points) — [arXiv 2605.12200](https://arxiv.org/html/2605.12200)

### Inferences
- Sensible split: the LLM finds, reads and tags events; ordinary code does the arithmetic.
- The first model to beat is the four-week same-weekday median. If the product cannot beat it, it should show that number.
- Event signals should be judged on event days as well as overall. EventCast's gain was concentrated there, and an average over all days will hide it.
- The realistic edge is probably not "weather". It is rare, local, large shocks (street closures, parades, station shutdowns) that a generic model lacks. This is a hypothesis; no source tested it for small shops.

### Gaps
- **No study was found showing that an LLM agent searching the live web for local events improves a small shop's demand forecast.** This would be new ground, not an established technique.
- No controlled test was found of whether memorised public datasets inflate LLM feature-engineering results, though GPT-4 can reproduce some public tables nearly verbatim — [arXiv 2404.06209](https://arxiv.org/html/2404.06209v3) [snippet]

## How should such a loop be evaluated honestly?

### Takeaway
Replay history one day at a time with only what was known then, keep a final period the agent cannot see, log every attempt, and promote only after a live shadow period. Historical tests of LLM judgement on past events are close to worthless, because the model and the search engine both already know what happened.

### Cited Findings

**Backtests**
- Rolling-origin evaluation (moving the forecast date forward and retesting) suits real use, and flawed evaluation often makes weak methods look competitive — [Hewamalage, Ackermann & Bergmeir, arXiv 2203.10716](https://arxiv.org/pdf/2203.10716)
- Leakage can come from preprocessing or feature extraction done before the train/test split, and from using the wrong forecast horizon — [same paper, section 3.4](https://arxiv.org/pdf/2203.10716)
- Use forecasts as they were issued, not observed weather. Open-Meteo's Previous Runs API gives values at fixed lead times of 1–7 days, mostly from January 2024 (GFS from March 2021). Commercial use has separate licence terms — [Open-Meteo](https://open-meteo.com/en/docs/historical-forecast-api)

**LLM knowledge leakage**
- Telling a model to ignore what it knows does not work. Across 9 models, cutoff instructions closed only 48% of the gap between pretended and true ignorance, and clean-looking reasoning did not prove absence of leakage. The authors advise testing only on events after every model's cutoff — [arXiv 2601.13717](https://arxiv.org/html/2601.13717v1)
- Google's `before:` filter leaked: for 71% of 393 questions at least one page contained strong post-cutoff information, and for 41% a page revealed the answer. Forecast scores looked far better with leaky pages (Brier 0.10 versus 0.24; lower is better) — [ACL 2026, arXiv 2602.00758](https://arxiv.org/html/2602.00758) [snippet]
- Treat a model's release date, plus a few months, as the bound on its knowledge; use time-stamped snapshots; test several separate windows; validate live — [Pitfalls in Evaluating Language Model Forecasters, arXiv 2506.00723](https://arxiv.org/html/2506.00723v1)

**Testing many ideas on the same data**
- Repeated submissions against one holdout lead to overfitting it. The Ladder algorithm addresses this with theoretical guarantees and has a parameter-free version — [Blum & Hardt, ICML 2015](https://proceedings.mlr.press/v37/blum15) [snippet]. The reusable holdout limits access through a privacy-style mechanism — [Google Research](https://research.google/blog/the-reusable-holdout-preserving-validity-in-adaptive-data-analysis/) [snippet]
- Consulting the holdout and then revising the method makes it part of the search; block the agent's internet access where it could reach the holdout — [Shin, arXiv 2603.17381v3](https://arxiv.org/html/2603.17381v3)

**[own test] Placebo search on public NYC data**
- Data: daily ridership at the 14 St–Union Sq complex, 1 January 2025–2 December 2026, 701 days, from [MTA Subway Hourly Ridership](https://data.ny.gov/d/5wq4-mkjj). Model: ridge regression on weekday and recent same-weekday levels, refit weekly. A loop tried 100 **purely random** on/off features, keeping any that lowered error on an 8-week search window. The final 12 weeks were untouched.

| Run | Random features kept | Search-window error (start 5.95%) | Holdout error (start 12.20%) |
|---|---|---|---|
| 0 | 32 | 4.40% | 12.21% |
| 1 | 32 | 4.90% | 12.35% |
| 2 | 31 | 4.47% | 12.90% |
| 3 | 33 | 4.33% | 12.45% |
| 4 | 29 | 4.49% | 12.46% |

- A naive keep-if-better loop therefore showed an 18–27% "improvement" from noise, while the holdout got slightly worse in all five runs. All 500 experiments took about 3 seconds on a laptop.
- "Same as last week" beat the ridge model in both windows (5.59% and 10.54%).
- Limits: one station, one model, one split, and ridership is not sales. It illustrates the mechanism; it does not measure the size of the effect for a shop.

### Inferences
Suggested promotion gate (a design proposal; thresholds are judgement, not from a source):
1. **Search** on rolling backtests. The scorer runs outside the agent's workspace and the agent sees only the score.
2. **Margin:** require a minimum improvement, e.g. at least 2% relative error, a majority of weekly windows improved, and a paired block-bootstrap interval excluding zero. Tighten as the number of attempts grows.
3. **Placebo check:** run the same loop on shuffled-date versions of each signal. If the real signal does not beat the shuffled ones, reject it.
4. **Selection window** separate from the search window, then a **sealed holdout** opened once per release.
5. **Live shadow:** log the challenger's forecast nightly, before the outcome, for at least 4 weeks. Promote only if it beats both the current model and the naive baseline.
6. **Rollback** to the naive baseline if the live error gets worse. A human approves every promotion.
- Every input needs two timestamps: when the event happens and when we learned of it. Nightly snapshots starting now create a leak-free archive that cannot be rebuilt later. This is the most time-sensitive action.
- Score cost as well as error: an unsold pastry and a missed sale cost different amounts. Forecast a range and choose the bake quantity from those costs.

### Gaps
- No source gives a minimum sales history for this setting. Four weeks of shadow running is a weak test for rare events; one shop may see only a handful a month.
- Pooling several shops would help with rare events, but no evidence specific to small NYC shops was found.

## What is the smallest convincing loop a small team could build and demo in a day or two?

### Takeaway
Build an autoresearch-style loop on public Union Square ridership, with permits, weather and calendar as candidate signals, and show it *rejecting* fake signals as well as accepting real ones. Present it as proof that the method works on foot traffic, not as proof of better bake numbers.

### Cited Findings
- **Stand-in target:** MTA hourly ridership by station complex covers [2020–2024](https://data.ny.gov/d/wujg-7c2s) and [2025 onward](https://data.ny.gov/d/5wq4-mkjj). Union Square is complex 602. The 2025+ set held data to 2 December 2026 when queried on 12 December, so it lags by about 10 days.
- **Candidate events:** NYC's historical permits go back to 2008, about 2.9 million rows, with location, street-closure type and times, but no column for when the permit was approved or published — [NYC Open Data bkfu-528j](https://data.cityofnewyork.us/d/bkfu-528j). A query for "Union Square" locations since January 2025 returned 715 rows, the latest starting 28 August 2026.
- **Real food sales for a second test:** over two years of daily servings for 7 dishes at one Stuttgart restaurant, with calendar and weather features, CC BY 4.0 — [Mendeley Data](https://data.mendeley.com/datasets/7s3ys9ntnz)
- A French bakery's 234,005 sales lines (January 2021–September 2022) are public through Kaggle, but the licence was not confirmed — [project using the data](https://anaya33.github.io/transaction-pattern-analysis) [snippet]
- The template is four files: contract, locked evaluator, one editable script, log — [Shin](https://arxiv.org/html/2603.17381v3); [autoresearch](https://github.com/karpathy/autoresearch)

### Inferences

**Minimal build (estimates, not sourced)**

| Part | What it is |
|---|---|
| `program.md` | Goal, rules, allowed data, "edit only `features`" |
| `evaluate` | Locked rolling backtest; prints one score; holds the sealed dates |
| `features` | The only file the agent edits; gets only data known by the forecast date |
| `results.tsv` | Every attempt: idea, score, keep/reject/crash |

- **Time:** half a day for data and the scorer, half a day for the loop and placebo test, half a day for a results page.
- **Compute:** a laptop; the backtest above ran in milliseconds. LLM calls are the main cost. Cap attempts (e.g. 50) and spend.
- **Where it runs:** locally or in CI, not in the nightly Netlify function. Production should load only an approved, versioned set of features or weights, so agent-written code never runs unattended in production.
- **Stack:** plain TypeScript can do the naive baseline and ridge regression. Add Python only if a pretrained model such as Chronos-2 proves worthwhile.

**Demo script**
1. Show the naive baseline and its error.
2. Let the agent propose 20–50 signals live, with a one-line reason for each.
3. Mix in fake signals (shuffled permits, random days). Show the naive loop falling for them and the gated loop rejecting them.
4. Open the sealed holdout once and report the result, even if it is "no improvement".
5. Show tonight's forecast being logged before the outcome is known.

**With no sales history, what is real on day one**
- Use a simple rule: the owner's usual quantity, times a capped adjustment (e.g. within ±15%) for a few explainable signals. Label it a prior, not a learned model.
- Collect one number per item per night by text: baked, left over, and whether it sold out and when. Sell-outs hide true demand, so "sold 40 of 40" must not be recorded as demand of 40.
- Begin learned adjustments only after the shop's own data beats the same-weekday baseline in shadow mode.

**Guardrails**
- Treat web pages, permits and event listings as untrusted text: the agent extracts fields into a fixed schema and never follows instructions found there.
- The search agent may propose events only for future dates. Never backtest it with live web search.
- No production credentials, phone numbers or shop data in the agent's workspace.

**Claims to avoid in the demo**
- "AI that improves itself nightly": one new data point per night cannot support that.
- Any waste-reduction percentage. Nothing here supports one for this product.
- Ridership accuracy presented as sales accuracy.

### Gaps
- Not tested: whether permits, weather or closings actually improve the Union Square ridership forecast. Only the baseline and placebo loop were run.
- The permit table has no publication date, so a historical permit backtest may leak permits filed late. Nightly snapshots fix this going forward.
- How well station ridership tracks a nearby shop's sales is unknown; it needs real shop data.
- LLM cost per loop was not measured, and Shin does not report it.
