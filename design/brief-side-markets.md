# Design brief: Proof side markets

Paste this into Claude Design. It describes the screens for Proof's new direction. See PROJECT.md for the business reasoning.

## What Proof is now

Proof automatically sells a small bakery's **spare capacity** in side markets, starting with **short-notice catering and office breakfast orders**. Every night it works out how much the shop will sell tomorrow and how much oven room is left, offers only that room to buyers who need food at short notice, and answers their requests within minutes. The owner just approves. Nobody has to look after it.

The customer's pitch is not "switch your caterer to us". Proof wins the orders a buyer's usual place can't take: short notice, a nearby one-off event, too big an order, a new office, or a special diet. And it answers first.

## Who uses it

- **The owner,** on a phone at night (8–9pm) and briefly before dawn (around 5am). One hand, tired, in a kitchen. Their job: glance at tomorrow, approve or edit a quote, done in under a minute.
- **The buyer,** for the public order page: an office manager, assistant or event planner who needs breakfast for 10–60 people tomorrow morning, near Union Square.
- **Near-term audience:** hackathon judges watching a live demo of one sandbox shop. Every number needs a visible "why".

## Demo shop (use this data)

- **Shop:** Union Square demo bakery (a sandbox, clearly labelled "Sandbox register").
- **Tomorrow, Sunday:** forecast 35 dozen bagels (a usual Sunday is 33); the shop's oven limit is 48 dozen, so there is **room for 13 dozen**. Cream cheese room: 6 lb.
- **Why tomorrow is busier:** Union Square Holiday Market +5%, a permitted film shoot nearby +5%, a [5] train change −4%.
- **Catering menu:**
  - **Bagel breakfast for 12:** a dozen bagels, 2 spreads. $65, serves 12, 4 hours' notice.
  - **Pastry box:** 12 pieces. $48, 4 hours' notice.
  - **Coffee traveler:** serves 10. $32.
  - **Big breakfast for 40:** 4 dozen bagels, 6 spreads, 4 coffee travelers. $290, 12 hours' notice.
- **Requests waiting:**
  - "Breakfast for 30 tomorrow 8:30am, 1 block away." Via Yelp, 6 minutes ago. Draft quote: 3 bagel breakfasts + 3 coffee travelers, $291, uses 3 of 13 dozen. Needs approval.
  - "Do you have gluten-free?" Direct email. Needs a reply.
  - ezCater order: 2 pastry boxes for Monday 9am, $96. Accept within 15 minutes.
- **This week from side markets:** $742 across 6 orders (Yelp 2, ezCater 3, direct 1). Label it sandbox.

## Screens

### 1. Tonight (phone first; the home screen)
- **Hero:** "Room for 13 dozen tomorrow", with a capacity bar showing forecast vs oven limit vs already sold to catering.
- **Needs you:** approval cards. Each shows the request, the draft quote, the capacity it uses, and the channel it came from. Actions: **Send quote**, **Edit**, **Decline**. The card is the main interaction.
- **Open tonight:** which channels are offering tomorrow's room.
  - **Google:** done automatically.
  - **ezCater:** "set notice to 4h", with a tap-to-confirm checklist, because there is no API.
  - **Yelp quotes:** on.
  - **Order page:** live.
- **Earned:** this week's side-market revenue in one line.
- Keep the bake sheet one tap away. It now includes catering orders.

### 2. Requests (inbox)
- One list across channels.
- **Statuses:** Needs approval → Quote sent → Paid → Ready → Done; also Declined and Expired.
- **Each row:** buyer, size, time, channel and a countdown where speed matters (ezCater about 15 minutes).
- **Detail view:** the conversation, the quote editor (trays, quantities, time, pickup or delivery), the capacity check and the payment link.

### 3. Catering menu
- Trays with price, serves, notice needed and daily maximum.
- A toggle for whether each tray is offered tomorrow, defaulting from spare capacity.

### 4. Channels
- One card per channel with its status and what Proof does on it:

| Channel | Status | What Proof does |
|---|---|---|
| **Google Business Profile** | Automatic | Posts "available tomorrow" each night and keeps the catering menu current |
| **Yelp Request a Quote** | Instant drafts | Drafts a quote for each request |
| **ezCater** | Owner confirms | Can't be automated; shows a nightly checklist and order alerts. 15% + 2.99% fees |
| **Order page** | Ours | Our own page; card fees only |
| **CaterCow, Sharebite** | Coming soon | By application |

### 5. Earnings (desktop-friendly)
- Side-market revenue by week and by channel.
- Orders vs room offered, showing how much spare capacity actually sold.
- Fees paid per channel.

### 6. Setup (step flow)
1. Shop type.
2. Connect register (sandbox).
3. **Oven limits:** the most the shop can make per product per day.
4. Catering menu.
5. Channels.
6. Approval preference: in the app now, by text later.

### 7. Public order page (buyer-facing, phone first)
- Shop name, "Breakfast catering near Union Square", the trays, "Available tomorrow from 7am", choice of date and time, pickup or delivery within a few blocks, and checkout.
- Must feel trustworthy and fast: no account, done in under a minute.

## States to design

- No room tomorrow (oven full): offers paused, with the reason.
- No requests yet.
- Quote expired.
- Payment failed.
- Channel not connected.
- Loading the nightly run.
- Sandbox labels everywhere data is made up.

## Design system

Use the existing Proof system: tokens in `src/index.css`, notes in `design/README.md`. Both themes follow the device setting, with a sun/moon toggle.

| | **Brownstone Night** (dark) | **Flour & Awning** (light) |
|---|---|---|
| Page | `#17100C` with faint grain | `#F4F4F1` |
| Cards | Solid `#221711`, hairline border | White, hairline border |
| Text | Steamed milk `#F1E6D4`, muted `#BBA88F` | Roast `#1E1712`, muted `#6A5D51` |
| Mustard `#E0A526` (bake more, room, money) | Text `#F2C46D` | Text `#7A5200` |
| Awning green (forecast, done, paid) | `#4FA383`, text `#7CCBA9` | `#1F5C4A`, text `#17493B` |
| Primary buttons | Light, dark text | Dark, white text |

- **No glows, gradients, blur or glass.**
- **Type:**
  - Headings: Facultad.
  - Body: DM Sans.
  - Numbers and small labels: DM Mono, in uppercase with letter spacing.
- **Icons:** Hugeicons.
- **Components:** shadcn/ui (Radix).
- **Motion:** short and calm, and must respect reduced motion.

## Rules

- **Phone first** for the owner and the buyer; desktop gets a sidebar.
- **Tap targets** at least 44px. WCAG AA contrast in both themes.
- **Honest numbers:**
  - Sandbox data is labelled as sandbox.
  - Fees are shown per channel.
  - No invented results.
- **One main action per screen.** On Tonight, that's approving the quote.
- **Plain words:** "room for 13 dozen", not "capacity utilization".
