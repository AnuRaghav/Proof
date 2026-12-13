# Handoff: Track C, businesses and payments

Built 2026-12-12 by Zach, straight on `main` (no `track-c-business` branch).

## What was built

- **Setup** (`src/screens/Setup.tsx`): the six steps from the brief, each saving on its own: what you make (name, cuisines used for matching), location (neighbourhood, lat/lng) and delivery radius, catering menu, minimum order / notice / blocked dates, Whop business id, phone for text alerts. A tick shows which steps are filled in. **New business** creates one (not sandbox) and switches to it.
- **Catering menu** (`src/screens/Menu.tsx`): add, edit and remove items (name, price, serves, notice, diets) and the business-wide rules. `MenuEditor` and `RulesEditor` are exported and reused by Setup.
- **`business.mts`**: `POST /api/business` with no id now creates a business (name required).
- **Public order page** (`src/screens/OrderPage.tsx`, `#/o/<draftId>`): the suggested order filled in, +/− quantities (44px), "See the whole menu", pickup or delivery, live total, minimum-order check, then **Pay**. Sandbox shows "Pay $X (sandbox)" and "no money moves". After paying it shows "Paid, thank you". Inactive links (not approved, declined, unknown) show "This order link isn't active". If the business isn't sandbox and hasn't connected Whop, the page says it can't take payment online.
- **`checkout.mts`**: `GET` as before plus `paid` and `canPay`; `POST /api/checkout` (`CheckoutRequest`) prices the order from the menu in code, refuses under the minimum, unapproved drafts and already-paid drafts. Sandbox: records the payment at once. Real: creates a Whop checkout and returns its URL.
- **`whop.mts`**: `createCheckout` (the reply link, always our order page), `startWhopCheckout` (Whop API), `verifyWebhook` (real), `priceOrder`, `recordPayment` (Order + Outcome "paid", draft approved → sent, idempotent on payment id), `paidOrderFor`.
- **`whop-webhook.mts`**: verifies, handles `payment.succeeded`, reads `draftId`, `items`, `fulfilment` from the payment metadata, records the order. 500 on failure so Whop retries.
- **Orders** (`src/screens/Orders.tsx`): upcoming orders, a four-week calendar (days with orders in green, blocked days struck through), the **Bake sheet** (bakeries) or **Prep sheet** (others) for the chosen day with totals per item, and past orders.
- **Model** (additions only): `CheckoutView.paid`, `CheckoutView.canPay`, `CheckoutRequest`, `CheckoutStart`. **Shared** additions: `Field`, `inputClass` in `parts.tsx`; `refresh()` on `useBusiness()`; `api.startCheckout`, `api.createBusiness`.
- **Tests** (`test/whop.test.mts`): Whop's published signature example, forged/tampered/stale/unsigned refusals, the webhook function's 401, menu pricing and minimum, and the Whop request body (with `fetch` stubbed).

## Whop: what we know (docs.whop.com, read 2026-12-12)

- **Checkout:** `POST https://api.whop.com/api/v1/checkout_configurations`, `Authorization: Bearer <key>`, body `account_id` (biz_…), an inline `variant` with the price, `metadata`, `redirect_url`; the response's `purchase_url` is the link. **Not confirmed:** the inline price fields (the schema says `billing_type: "one_time"`, an SDK example says `plan_type`) and whether a `product_id` is required. `startWhopCheckout` sends `initial_price`, `billing_type`, `currency` and `product_id` from `WHOP_PRODUCT_ID` if set. **Test against Whop's sandbox first** (`WHOP_API_BASE=https://sandbox-api.whop.com/api/v1`).
- **Webhooks:** confirmed, and tested against Whop's own example. Headers `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,<base64>`); HMAC-SHA256 of `id.timestamp.body` keyed with the whole `ws_…` secret; 5-minute window. Register `payment.succeeded` at `https://<site>/api/whop-webhook`.
- **Fees:** 2.7% + $0.30 per domestic card payment (more for international cards); payouts e.g. $2.50 per next-day ACH. The page says this applies to new merchants. Not shown on Earnings yet.
- **Food:** **not answered.** Whop's prohibited list doesn't mention food or catering, and physical goods are supported, but nothing says catering is allowed. Ask Whop support before real payments (Evan, section 4). Fallback: Square.
- **Payouts:** the business sets up Whop Payments in its Whop dashboard (Balances, KYC, bank account); instant, daily or weekly.

## Still faked or not built

- No real Whop payment has been made. The demo uses sandbox pay; every seed business is sandbox.
- "Connect Whop" is pasting a `biz_…` id, not an OAuth connect.
- Location needs lat/lng typed in; no address lookup.
- No sign-in: anyone with the URL can create or edit a business.
- Payment failed: the page shows the error and lets the buyer try again; Whop's own failure events (`payment.failed`) aren't handled.
- Orders can't be marked ready/done or refunded from the app.

## How to try it

1. `pnpm dev`, open http://localhost:5173, Requests → **Approve** the breakfast request.
2. Open http://localhost:5173/#/o/d-demo-breakfast, change quantities, pick delivery, **Pay (sandbox)**.
3. Orders shows it on the calendar and the bake sheet; Earnings counts it.
4. `curl -X POST http://localhost:5173/api/seed` to reset.

## Environment variables

`WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET` (the `ws_…` secret), optional `WHOP_PRODUCT_ID`, optional `WHOP_COMPANY_ID` (fallback `biz_…` for businesses that haven't connected their own Whop account), optional `WHOP_API_BASE` (Whop sandbox). Without `WHOP_API_KEY` everything is sandbox.

## For other tracks

- **Track B:** approving still calls `createCheckout`; the link is our order page. A paid draft moves from approved to sent automatically.
- **Track A:** paid orders carry `source` and `paidAt`, and Outcomes "paid" are written, for Earnings and learning.
