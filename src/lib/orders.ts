// How an order's money reads to the owner, shared by Orders and the order page.
import type { Order } from "@/lib/api";
import { money } from "@/lib/format";

export const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });

/** Where a deposit order's balance stands, in the owner's words. */
export function balanceLine(o: Order): string | null {
  const d = o.deposit;
  if (!d) return null;
  const b = d.balance;
  const paid = `${money(d.cents)} deposit paid`;
  if (b.status === "paid") return `${paid} · balance ${money(b.cents)} paid${b.paidAt ? ` ${shortDay(b.paidAt)}` : ""}`;
  if (b.status === "scheduled") return `${paid} · Whop charges the buyer's saved card ${money(b.cents)}${b.chargeAt ? ` on ${shortDay(b.chargeAt)}` : ""}`;
  if (b.status === "sent") return `${paid} · Whop emailed an invoice for ${money(b.cents)}${b.dueAt ? `, due ${shortDay(b.dueAt)}` : ""}`;
  if (b.status === "past_due") return `${paid} · the ${money(b.cents)} invoice is past due`;
  if (b.status === "void") return `${paid} · the balance invoice was voided`;
  return `${paid} · balance ${money(b.cents)} not billed yet`;
}
