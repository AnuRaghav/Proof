# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Owners of small NYC food shops, bakeries first. The owner checks tomorrow's sheet on their phone around 8–9pm, then glances at it again around 5am before baking. The web dashboard is for setup and for looking back.

Near-term audience: hackathon judges watching a live demo of one sandbox shop. The "why" behind every number has to be clear.

## Product Purpose
Every night Proof reads public city signals (weather, permitted street events, subway disruptions at the shop's stations, school closings) and the shop's own sales, and says how much to bake tomorrow. Success is less unsold stock and fewer sellouts, without guesswork.

## Positioning
Very local NYC signals (street permits, the school calendar, alerts for the shop's own stations), delivered as a short sheet and a text message, with a visible reason for every adjustment. Competitors such as Lineup.ai already forecast with weather and events, so the claim is not "first to forecast".

## Operating Context
Kitchen at dawn, phone in hand or a printed sheet. Text message reply from the shop's number. One nightly run at about 8pm New York time.

## Capabilities and Constraints
- Live today: nightly signals through String, saved to Netlify Blobs; web page; Twilio text reply.
- Register: a sandbox register for one demo shop (a Union Square bakery). Square, Toast and Clover are not connected.
- Signal effects are starting estimates until Proof learns a shop's own effects from its sales.
- Competitor watching and Google Maps busy-times are not built.
- Terminology: "Bake sheet" for bakeries, "Prep sheet" for other shop types.

## Brand Commitments
Name Proof. Rising-dough logo and Brownstone Morning palette in `design/`.

## Evidence on Hand
No real shop sales. Sandbox register data must always be labelled as sandbox. No testimonials, accuracy figures or waste-reduction claims exist; do not invent them.

## Product Principles
- Every number shows where it came from.
- Real data or clearly labelled sandbox data, never unlabelled samples.
- One glance at night, one at dawn: the answer first, detail after.
- Code does the arithmetic; signals only explain and adjust.

## Accessibility & Inclusion
WCAG AA contrast, 44px tap targets, reduced-motion support.
