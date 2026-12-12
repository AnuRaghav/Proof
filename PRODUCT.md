# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Owners of small NYC food shops, bakeries first. The owner checks tomorrow's sheet on their phone around 8–9pm, then glances at it again around 5am before baking. The web dashboard is for setup and for looking back.

Near-term audience: hackathon judges watching a live demo of one sandbox shop. The "why" behind every number has to be clear.

## Product Purpose
Proof sells a bakery's spare capacity in side markets automatically, starting with short-notice catering and office breakfast orders, so the shop earns extra revenue without anyone looking after it. Every night it reads the shop's sales and public city signals (weather, permitted street events, subway disruptions, school closings), works out tomorrow's bake and how much room is left, and offers only that room to urgent buyers. The owner approves by text. Success is extra paid orders on days the ovens would otherwise sit partly idle, plus less unsold stock. See PROJECT.md for the full direction.

## Positioning
Not "switch your caterer to us": Proof wins the orders a customer's usual supplier can't take (short notice, wrong place, too big, new office, special diet), and it answers first. The moat is knowing the night before how much each day can still take. Competitors such as Lineup.ai already forecast with weather and events, and ezCater already lists caterers, so the claim is not "first to forecast" or "first marketplace".

## Operating Context
Kitchen at dawn, phone in hand or a printed sheet. Text message reply from the shop's number. One nightly run at about 8pm New York time.

## Capabilities and Constraints
- Live today: nightly signals through String, saved to Netlify Blobs; web page; Twilio text reply.
- Register: a sandbox register for one demo shop (a Union Square bakery). Square, Toast and Clover are not connected.
- Signal effects are starting estimates until Proof learns a shop's own effects from its sales.
- Competitor watching and Google Maps busy-times are not built.
- Side markets are not built yet: no catering menu, order page, quote flow or channel listings. ezCater and the delivery apps have no open API for small shops, so some steps stay owner-confirmed.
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
