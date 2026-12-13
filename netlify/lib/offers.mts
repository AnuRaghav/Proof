// Deposits and first-order codes: pure rules shared by the Netlify functions and the browser.
// Imports types only, so the order page can work out a deposit as the buyer changes quantities.
import type { Business, Order, PromoChannel, PromoCode } from "./model.mts";

/** The deposit a buyer pays now for an order of totalCents, or null when they pay it all at once. */
export function depositFor(business: Pick<Business, "deposit">, totalCents: number): { cents: number; balanceCents: number } | null {
  const d = business.deposit;
  if (!d || d.percent <= 0 || d.percent >= 100 || totalCents < d.fromCents) return null;
  const cents = Math.round((totalCents * d.percent) / 100);
  return { cents, balanceCents: totalCents - cents };
}

export const PROMO_CHANNELS: Record<PromoChannel, string> = { leads: "Lead emails", posts: "Your posts" };

/** "Sunshine Bagels" + leads → "SUNSHINE-EVENTS10". Whop stores codes lowercase and matches them ignoring case. */
export function promoCodeFor(businessName: string, channel: PromoChannel, percentOff: number): string {
  const word = businessName.toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim().split(/\s+/)[0]?.slice(0, 12) || "PROOF";
  return `${word}-${channel === "leads" ? "EVENTS" : "POSTS"}${percentOff}`;
}

/**
 * The codes a business should have for an offer of percentOff (0 turns the offer off). Keeps a code Whop already
 * has when nothing about it changed, so its Whop id and its orders stay linked.
 */
export function planPromoCodes(business: Pick<Business, "name" | "promoCodes">, percentOff: number): PromoCode[] {
  if (percentOff <= 0) return [];
  return (Object.keys(PROMO_CHANNELS) as PromoChannel[]).map((channel) => {
    const code = promoCodeFor(business.name, channel, percentOff);
    const kept = business.promoCodes?.find((p) => p.channel === channel && p.code === code && p.percentOff === percentOff);
    return kept ?? { channel, code, percentOff };
  });
}

/** The business's first-order offer for a channel, as a line for a draft, or "" when it has none. */
export function offerLine(business: Pick<Business, "promoCodes">, channel: PromoChannel): string {
  const p = business.promoCodes?.find((c) => c.channel === channel);
  return p ? `First order with us? Use code ${p.code} at checkout for ${p.percentOff}% off.` : "";
}

/** Which of the business's codes a buyer used, by Whop's promo id or by the code as typed (any case). */
export function findPromo(business: Pick<Business, "promoCodes">, by: { whopId?: string | null; code?: string | null }): PromoCode | undefined {
  const typed = by.code?.trim().toLowerCase();
  return business.promoCodes?.find((p) => (by.whopId && p.whopId === by.whopId) || (typed && p.code.toLowerCase() === typed));
}

/** What the buyer has paid so far: the whole order, or the deposit plus the balance once it's paid. */
export function paidCents(order: Pick<Order, "totalCents" | "deposit">): number {
  if (!order.deposit) return order.totalCents;
  return order.deposit.cents + (order.deposit.balance.status === "paid" ? order.deposit.balance.cents : 0);
}

/** What the business keeps from an order: what was paid, less refunds. */
export const netCents = (order: Pick<Order, "totalCents" | "deposit" | "refundedCents">) => Math.max(0, paidCents(order) - (order.refundedCents ?? 0));
