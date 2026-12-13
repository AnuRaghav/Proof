# Design brief: Proof catering requests

Paste this into Claude Design. It describes the screens for Proof's current direction. See `PROJECT.md` for the reasoning and architecture.

## What Proof is

Proof connects food businesses with people who want catering. String agents search the internet, including social media posts and stories, forums and the open web, for people asking for catering. Proof works out what each person wants, matches the request to a business that can fill it, and drafts a reply with an offer and a payment link. The owner approves before anything is sent. The buyer pays through Whop.

Catering is usually booked about a week ahead, so the screens are about **finding and winning requests**, not about tomorrow's oven.

## Who uses it

- **The owner** of a small food business (bakery, sushi shop, boba shop, restaurant), on a phone between service. Their job: see a new request, check why it matched, approve or edit the reply, done in under a minute.
- **The buyer,** on the public order page: someone who posted asking for food for an event, got a reply, and taps the link to order and pay.
- **Near-term audience:** hackathon judges watching a live demo. Every request needs a visible "where it was found" and "why it matched".

## Demo business (use this data)

- **Business:** **Sunshine Bagels**, 717 Saw Mill River Rd, Ardsley, NY 10502 (Westchester), our launch shop. Real: the address, the hours (Mon–Sat 5:30am–4pm, Sun 6am–3pm), and that it sells bagels (including rainbow bagels), breakfast sandwiches, doughnuts and coffee, with online ordering for pickup. **Placeholders until the owners confirm:** the catering menu, prices, notice, minimum order and delivery. Everything is labelled "Sandbox". Minimum order $60. At least 48 hours' notice. Blocked: Dec 24–25.
- **Catering menu (placeholder prices):**
  - **Bagel platter for 12:** a dozen bagels, 2 cream cheeses. $65.
  - **Doughnut box:** a dozen. $48.
  - **Coffee traveler:** serves 10. $32.
  - **Rainbow bagel party platter:** serves 30. $95. 72 hours' notice.
  - **Brunch spread for 40:** bagels, spreads, lox, whitefish salad. $290.
- **The shop's edge:** it opens at 5:30am, so trays can be ready before offices, schools and teams start.
- **Requests waiting:**
  - "Planning a team breakfast for ~30 people next Friday at our Elmsford office, any bagel place nearby that caters??" Found in a **public story**, 22 minutes ago, expires in 23h. Matched because: makes bagel platters, 2.6 mi away, free next Friday. Draft: 3 bagel platters + 3 coffee travelers, $291, ready from 7am.
  - "Need bagels and spreads for about 30 for a shiva on <date> in Dobbs Ferry, gluten-free options if possible." Found on a **neighbourhood forum**, 3 hours ago. Matched because: makes bagel platters, 1.9 mi away. Warning: no gluten-free bagels on the menu. The draft offers condolences, offers a platter for 30 and asks whether regular bagels work.
  - "Who can cater sushi for 20 next Saturday? Hartsdale/Scarsdale area" Found on **X**, 1 hour ago. **Not matched** to Sunshine; sent to another business (Hartsdale demo sushi) and shown only on Sources.
- **Typical Westchester bagel catering to design for:**
  - Office breakfasts.
  - School and PTA teacher breakfasts.
  - Sports-team mornings.
  - Kids' birthday brunches.
  - Shiva platters and Yom Kippur break-fast.
  - Open houses.
- **This month (sandbox):** 41 requests found, 11 matched to Sunshine (2 of them real r/Westchester posts), 6 replies sent, 3 orders won, $512.

## Screens

### 1. Requests (phone first; the home screen)
- **Hero:** "3 new requests for you", with the soonest-expiring one first.
- **Request card** (the main interaction):
  - The request in the poster's words, with the source (story, post, forum, Yelp, direct), when it was posted and, for stories, a countdown until it disappears.
  - What Proof understood: food, headcount, date, place, diet.
  - **Why it matched:** short reasons ("makes breakfast catering · 0.4 mi · free Dec 19"), and any warning ("no gluten-free cake").
  - The drafted reply and the suggested order with its total.
  - Actions: **Approve**, **Edit**, **Decline**. After approving: **Copy reply and open post**, because in the first version the owner posts the reply from the business account.
- Statuses: New → Approved → Sent → Paid; also Declined and Expired.

### 2. Orders
- Upcoming paid orders by date: buyer, items, total, pickup or delivery, time.
- A calendar view of the next few weeks, so the owner sees busy days before approving more.
- The **prep sheet** for a chosen day ("Bake sheet" for bakeries).

### 3. Catering menu (desktop-friendly)
- Items with price, serves, notice needed and diets.
- Business-wide: minimum order, delivery radius, blocked dates.

### 4. Sources
- One card per source: social posts, stories, forums, the web, Yelp, direct requests.
- Each shows: on or off, requests found this week, how many matched this business, orders won.
- A feed of recent finds, including ones that went to other businesses, so judges can see String working.

### 5. Earnings (desktop-friendly)
- A funnel: found → matched → replied → paid, by source.
- Revenue by week and by source. Fees paid (Whop).

### 6. Setup (step flow)
1. Business type and what it makes.
2. Location and delivery radius.
3. Catering menu.
4. Minimum order, notice and blocked dates.
5. Connect Whop for payouts.
6. Alerts: push notifications; text (Twilio) as a backup.

### 7. Public order page (buyer-facing, phone first)
- Opens from the reply link. Business name, "Catering for your event on Fri Dec 19", the suggested order already filled in, editable quantities, pickup or delivery, and pay with Whop.
- Must feel trustworthy and fast: no account, done in under a minute.

## States to design

- No requests yet (String still searching): show the sources being searched.
- Request expired (story gone or event date passed).
- Request with a warning (diet or notice the business can't meet).
- Draft declined.
- Payment failed.
- Whop not connected.
- Sandbox labels everywhere data is made up.

## Design system

Use the existing Proof system: tokens in `src/index.css`, notes in `design/README.md`. Both themes follow the device setting, with a sun/moon toggle.

| | **Brownstone Night** (dark) | **Flour & Awning** (light) |
|---|---|---|
| Page | `#17100C` with faint grain | `#F4F4F1` |
| Cards | Solid `#221711`, hairline border | White, hairline border |
| Text | Steamed milk `#F1E6D4`, muted `#BBA88F` | Roast `#1E1712`, muted `#6A5D51` |
| Mustard `#E0A526` (new, needs you, money) | Text `#F2C46D` | Text `#7A5200` |
| Awning green (matched, sent, paid) | `#4FA383`, text `#7CCBA9` | `#1F5C4A`, text `#17493B` |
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
  - Fees are shown.
  - No invented results.
- **Every request shows where it was found and why it matched.**
- **One main action per screen.** On Requests, that's approving the reply.
- **Plain words:** "found in a story 22 min ago", not "lead ingested".
