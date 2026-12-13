# Handoff: more of Whop (2026-12-13)

Six Whop features on top of Track C's checkout. Every Whop field name below was read from Whop's OpenAPI spec (`https://api.whop.com/api/v1/openapi.json`, 2026-12-13). None of these calls has been made against a live Whop account yet: **try them in Whop's sandbox first** (`WHOP_API_BASE=https://sandbox-api.whop.com/api/v1`, with a sandbox key).

## What's built

| # | Feature | Where | Whop calls |
|---|---|---|---|
| 2 | **Sign in with Whop** for owners. Off until `WHOP_CLIENT_ID` is set; then a real business is only shown to and changed by its owners. Sandbox businesses stay open for the demo. | `netlify/lib/auth.mts`, `netlify/functions/auth.mts`, `src/components/WhopAccount.tsx`; every owner endpoint calls `ownedBusiness` | `/oauth/authorize`, `/oauth/token`, `/oauth/userinfo` (PKCE, server side); `GET /authorized_users?account_id&user_id` to link a user to the businesses whose Whop team they're on |
| 3 | **Refunds and disputes.** The owner refunds all or part of an order from Orders. Refund and dispute webhooks update the order. Disputes are answered in Whop's dashboard. | `refundOrder`, `toDispute`, `applyWhopEvent` in `whop.mts`; `POST /api/orders` | `GET /payments/{id}`, `POST /payments/{id}/refund` (`partial_amount`); webhooks `refund.*`, `dispute.*` |
| 4 | **Deposits.** Orders from a set amount pay a set percent up front (Setup → Deposits and codes). On Orders, "Bill the balance" creates a Whop invoice: Whop charges the buyer's saved card the day before the event, or emails the invoice if no card was saved. | `offers.mts` (`depositFor`), `checkout.mts`, `billBalance` in `whop.mts` | checkout `metadata.kind = "deposit"`; `POST /invoices`, then `/invoices/{id}/issue` (`charge_at`) or `/invoices/{id}/send`; webhooks `invoice.paid`, `invoice.past_due`, `invoice.voided` |
| 5 | **Owner push alerts** in the Whop app: new requests, new event leads, paid orders, new disputes. Only the business's team, never buyers. | `pushOwner` in `whop.mts`; `notify.mts`; `lead-run.mts` (`matchLeads`) | `POST /notifications` with `account_id` and `user_ids` |
| 6 | **An order page with messages beside it.** Tap an order on Orders to open `#/orders/<id>`: items, payment, deposit, refunds, dispute, code and where it came from, with Refund and Bill the balance. The buyer chat sits on the right; on a phone it's a chat bubble that opens full screen. Live orders use Whop's chat element (token for the signed-in owner). Sandbox orders keep the thread in Proof (`messages` store), labelled Sandbox and sent to nobody. **Buyer side:** after paying, Whop sends the buyer back to `#/o/<draft>?k=<key>`; that page shows the same chat (Whop's element signed in as the buyer, via `POST /access_tokens` with their `user_id`). The key is an HMAC of the draft id (`netlify/lib/buyer.mts`, secret `SESSION_SECRET` or else `WHOP_API_KEY`), because the plain order link can be public. Sandbox orders show an "Open the buyer's side" link so the demo shows both sides. Untested against Whop: whether our key may make a token for a buyer. | `src/screens/OrderDetail.tsx`, `src/screens/OrderPage.tsx`, `src/components/ChatThread.tsx`, `src/components/BuyerChat.tsx`, `netlify/functions/buyer-chat.mts`, `GET /api/orders?order=`, `POST /api/message` | `POST /access_tokens`, `POST /channels` (support) |
| 7 | **First-order codes.** Setup sets a discount %, and Proof makes one Whop promo code for lead emails and one for posts. New drafts carry the code. Buyers type it on Whop's checkout, and the order records which channel's code it used. Earnings lists orders per code. | `offers.mts`, `syncPromoCodes` in `whop.mts`, `leads.mts`, `promote.mts`, `sources.mts` | `POST /promo_codes` (`new_users_only`, `one_per_customer`, `promo_duration_months: 1`), `/promo_codes/{id}/deactivate`; `payment.promo_code_id` on the webhook |
| 8 | **Lead invoices.** Approving a lead email that has an address makes a Whop invoice for the suggested order, one line per menu item, and Whop emails it to the organiser. The email's menu link becomes the invoice link. Paying records the order as usual. Sandbox leads link to the order page instead. | `invoiceLead` in `whop.mts`, `leads.mts` (approve) | `POST /invoices` (`email_address`, inline `variant` per item, `metadata.kind = "lead"`), then `/invoices/{id}/send`; webhooks `invoice.paid` and `payment.succeeded` (deduped) |

Nothing reaches a buyer without the owner: refunds and balance invoices need the owner's tap, and push alerts only go to the business's own team.

Sandbox: deposits, refunds and billing the balance work without Whop (the balance is marked paid at once). The order page has a code box that stands in for Whop's. The sandbox bakery takes 25% down on orders of $250 or more and offers 10% off (`SUNSHINE-EVENTS10`, `SUNSHINE-POSTS10`). Those are placeholders until the owners decide.

## To turn it on

1. **Webhook events:** add `refund.created`, `refund.updated`, `dispute.created`, `dispute.updated`, `invoice.paid`, `invoice.past_due` and `invoice.voided` to the webhook at `/api/whop-webhook`.
2. **API key permissions:** refunds (`payment:...` refund), invoices (`invoice:create`, and `payment:charge` to charge a saved card), promo codes, `company:authorized_user:read` for sign-in, and `member:basic:read`, so payments carry `member_id` (needed to bill the balance).
3. **Push notifications:** Whop sends these only from an **app** API key. With an account key the call fails, is logged, and nothing else breaks. Set `WHOP_PUSH=off` to stop trying.
4. **Sign in with Whop:** create an OAuth app in Whop's developer dashboard, with redirect URI `https://<site>/api/auth/callback`, and set:
   - `WHOP_CLIENT_ID` (`app_…`), `WHOP_CLIENT_SECRET` and `SESSION_SECRET` (any long random string).
   - Optional: `WHOP_OAUTH_BASE` (default `https://api.whop.com`).
   - Turning it on hides real businesses from anyone not signed in as their owner.

## Not confirmed (check in Whop's sandbox)

- Whether a card paid through a checkout link is saved (`payment_method_id` on the payment). If not, billing the balance always emails an invoice.
- Whether a company-wide promo code applies to the inline one-time price on our checkout configuration.
- Whether paying an invoice also fires `payment.succeeded` with the invoice's metadata. Both paths are handled.
- Whop's `/oauth/token` call with a client secret. The docs show a public PKCE client, and we send the secret too when it's set.
- `buyerChats` now reads the account owner from `GET /accounts/{id}`. The old `/companies/{id}` path isn't in the current spec.
