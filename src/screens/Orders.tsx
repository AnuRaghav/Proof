// Track C owns this file. Upcoming orders, a calendar of the next four weeks, and the prep sheet for a day.
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BuyerChat, CHAT_TOKEN_REFRESH_MS } from "@/components/BuyerChat";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type BuyerChats, type Order, type OrderAction } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { foundWhere, money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";
import { paidCents, PROMO_CHANNELS } from "../../netlify/lib/offers.mts";

const nyDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayName = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

export function Orders() {
  const orders = useBusinessData(api.orders);
  const business = useBusinessData(api.business);
  // Whop chat, for talking to a buyer inside their order. Sandbox: { sandbox: true }, and orders have no chat.
  const chats = useBusinessData(api.buyerChats);
  const { reload: reloadChats } = chats;
  useEffect(() => {
    const id = setInterval(reloadChats, CHAT_TOKEN_REFRESH_MS);
    return () => clearInterval(id);
  }, [reloadChats]);
  return (
    <Loaded state={business}>
      {(b) => (
        <Page title="Orders" about={`Paid catering orders, the next four weeks, and the ${sheetName(b).toLowerCase()} for a day.`}>
          <Loaded state={orders}>{({ orders: list }) => <OrdersBody orders={list} business={b} chats={chats.data} onChange={orders.reload} />}</Loaded>
        </Page>
      )}
    </Loaded>
  );
}

/** "Bake sheet" for bakeries, "Prep sheet" for everyone else. */
const sheetName = (b: Business) => (b.cuisines.includes("bakery") ? "Bake sheet" : "Prep sheet");

function OrdersBody({ orders, business, chats, onChange }: { orders: Order[]; business: Business; chats?: BuyerChats; onChange: () => void }) {
  const today = nyDay(new Date().toISOString());
  const live = orders.filter((o) => o.status !== "refunded");
  const refunded = orders.filter((o) => o.status === "refunded").reverse();
  const byDay = useMemo(() => {
    const m = new Map<string, Order[]>();
    for (const o of live) m.set(nyDay(o.eventAt), [...(m.get(nyDay(o.eventAt)) ?? []), o]);
    return m;
  }, [live]);
  const upcoming = live.filter((o) => nyDay(o.eventAt) >= today);
  const past = live.filter((o) => nyDay(o.eventAt) < today).reverse();
  const [day, setDay] = useState(() => (upcoming[0] ? nyDay(upcoming[0].eventAt) : today));
  const name = (id: string) => business.menu.find((m) => m.id === id)?.name ?? id;

  return (
    <>
      {business.sandbox && <div><SandboxTag /></div>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Upcoming</h2>
          <Panel as="div" className="divide-y divide-line">
            {upcoming.length === 0 && <p className="m-0 p-4 text-sm text-ink-muted">No upcoming orders. Paid orders from approved replies show here.</p>}
            {upcoming.map((o) => <OrderRow key={o.id} order={o} name={name} chats={chats} onChange={onChange} onPick={() => setDay(nyDay(o.eventAt))} />)}
          </Panel>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Next four weeks</h2>
          <Panel className="p-3">
            <div className="grid grid-cols-7 gap-1 text-center">
              {[...Array(7)].map((_, i) => (
                <span key={i} className="label text-[10px]">{dayName(addDays(today, i), { weekday: "narrow" })}</span>
              ))}
              {[...Array(28)].map((_, i) => {
                const d = addDays(today, i);
                const n = byDay.get(d)?.length ?? 0;
                const blocked = business.blockedDates.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDay(d)}
                    aria-pressed={day === d}
                    aria-label={`${dayName(d, { weekday: "long", month: "long", day: "numeric" })}: ${n} order${n === 1 ? "" : "s"}${blocked ? ", blocked" : ""}`}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-[8px] text-xs",
                      day === d ? "bg-ink text-on-ink" : n > 0 ? "bg-down-bg text-down" : blocked ? "bg-neutral-bg text-ink-muted line-through" : "hover:bg-accent",
                    )}
                  >
                    <span className="num">{dayName(d, { day: "numeric" })}</span>
                    {n > 0 && <span className="num text-[10px]">{n}</span>}
                  </button>
                );
              })}
            </div>
          </Panel>
          <PrepSheet day={day} orders={byDay.get(day) ?? []} business={business} name={name} />
        </section>
      </div>

      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Past</h2>
          <Panel as="div" className="divide-y divide-line">
            {past.map((o) => <OrderRow key={o.id} order={o} name={name} chats={chats} onChange={onChange} />)}
          </Panel>
        </section>
      )}

      {refunded.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Refunded</h2>
          <Panel as="div" className="divide-y divide-line">
            {refunded.map((o) => <OrderRow key={o.id} order={o} name={name} chats={chats} onChange={onChange} />)}
          </Panel>
        </section>
      )}
    </>
  );
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });

/** Where a deposit order's balance stands, in the owner's words. */
function balanceLine(o: Order): string | null {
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

function OrderRow({ order: o, name, chats, onChange, onPick }: { order: Order; name: (id: string) => string; chats?: BuyerChats; onChange: () => void; onPick?: () => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState<OrderAction["action"] | "chat" | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const left = paidCents(o) - (o.refundedCents ?? 0);
  const canBill = o.deposit && ["due", "past_due"].includes(o.deposit.balance.status);
  const liveChat = chats && !chats.sandbox && o.whopUserId ? chats : null;
  const balance = balanceLine(o);

  const act = async (action: OrderAction) => {
    setBusy(action.action);
    try {
      await api.orderAction(action);
      toast.success(action.action === "refund" ? "Refund sent through Whop" : "Balance billed through Whop");
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const refund = () => {
    if (!businessId) return;
    const typed = window.prompt(`Refund how much to the buyer's card? Up to ${money(left)}.`, (left / 100).toFixed(2));
    if (typed === null) return;
    const cents = Math.round(Number(typed.replace(/[$,\s]/g, "")) * 100);
    if (!Number.isFinite(cents) || cents <= 0 || cents > left) return void toast.error(`Enter an amount up to ${money(left)}.`);
    if (!window.confirm(`${o.sandbox ? "Sandbox: no money moves. " : ""}Whop refunds ${money(cents)} to the buyer's card and emails them. This can't be undone.`)) return;
    void act({ businessId, orderId: o.id, action: "refund", ...(cents < left && { amountCents: cents }) });
  };

  const bill = () => {
    if (!businessId || !o.deposit) return;
    const how = o.whopPaymentMethodId ? "Whop charges the card the buyer saved, the day before the event" : "Whop emails the buyer an invoice, due at the event";
    if (!window.confirm(`${o.sandbox ? "Sandbox: no money moves. " : ""}Bill the ${money(o.deposit.balance.cents)} balance? ${how}.`)) return;
    void act({ businessId, orderId: o.id, action: "bill_balance" });
  };

  const chat = async () => {
    if (channelId) return setChannelId(null);
    if (!businessId) return;
    setBusy("chat");
    try {
      setChannelId((await api.openBuyerChat(businessId, o.id)).channelId);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-1 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {onPick ? <button type="button" className="min-h-6 font-semibold underline-offset-4 hover:underline" onClick={onPick}>{whenNY(o.eventAt)}</button> : <strong>{whenNY(o.eventAt)}</strong>}
        <Pill tone={o.status === "paid" ? "done" : "neutral"}>{o.status}</Pill>
        {o.dispute && <Pill tone="needs">disputed</Pill>}
        {o.promo && <Pill tone="neutral">code {o.promo.code}</Pill>}
        {o.sandbox && <SandboxTag />}
      </div>
      <span>{o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")}</span>
      <span className="text-ink-muted">
        {o.fulfilment} · <span className="num">{money(o.totalCents)}</span> · found {foundWhere[o.source]}
        {o.promo ? ` · first-order code from ${PROMO_CHANNELS[o.promo.channel].toLowerCase()}` : ""}
      </span>
      {balance && <span className={cn(o.deposit?.balance.status === "past_due" ? "text-up" : "text-ink-muted")}>{balance}</span>}
      {(o.refundedCents ?? 0) > 0 && <span className="text-ink-muted">Refunded <span className="num">{money(o.refundedCents!)}</span> through Whop</span>}
      {o.dispute && (
        <span className="text-up">
          {o.dispute.inquiry ? "The buyer's bank is asking about" : "The buyer's bank opened a dispute on"} <span className="num">{money(o.dispute.amountCents)}</span>
          {o.dispute.reason ? ` (${o.dispute.reason})` : ""}: {o.dispute.status.replace(/_/g, " ")}. Answer it in your Whop dashboard
          {o.dispute.evidenceDueAt ? ` by ${shortDay(o.dispute.evidenceDueAt)}` : ""}.
        </span>
      )}
      {(canBill || left > 0 || liveChat) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {canBill && <Button size="sm" className="min-h-11" disabled={busy !== null} onClick={bill}>{busy === "bill_balance" ? "Billing…" : `Bill the ${money(o.deposit!.balance.cents)} balance`}</Button>}
          {liveChat && <Button size="sm" variant="glass" className="min-h-11" disabled={busy !== null} aria-expanded={Boolean(channelId)} onClick={chat}>{busy === "chat" ? "Opening…" : channelId ? "Hide chat" : "Chat with the buyer"}</Button>}
          {left > 0 && !o.dispute && <Button size="sm" variant="ghost" className="min-h-11" disabled={busy !== null} onClick={refund}>{busy === "refund" ? "Refunding…" : "Refund"}</Button>}
        </div>
      )}
      {liveChat && channelId && (
        <div className="mt-2 overflow-hidden rounded-[12px] border border-line">
          <BuyerChat token={liveChat.token} accountId={liveChat.accountId} channelId={channelId} height="min(420px, 60dvh)" />
        </div>
      )}
    </div>
  );
}

function PrepSheet({ day, orders, business, name }: { day: string; orders: Order[]; business: Business; name: (id: string) => string }) {
  const totals = new Map<string, number>();
  for (const o of orders) for (const i of o.items) totals.set(i.menuItemId, (totals.get(i.menuItemId) ?? 0) + i.quantity);
  const sorted = [...orders].sort((a, b) => a.eventAt.localeCompare(b.eventAt));
  return (
    <Panel className="flex flex-col gap-3 p-4 text-sm">
      <h3 className="m-0 text-base font-semibold">{sheetName(business)} · {dayName(day, { weekday: "short", month: "short", day: "numeric" })}</h3>
      {orders.length === 0 ? (
        <p className="m-0 text-ink-muted">No catering orders this day.{business.blockedDates.includes(day) ? " Blocked for catering." : ""}</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {[...totals].map(([id, n]) => (
              <li key={id} className="flex justify-between"><span>{name(id)}</span><span className="num">× {n}</span></li>
            ))}
          </ul>
          <div className="flex flex-col gap-1 border-t border-line pt-2 text-xs text-ink-muted">
            {sorted.map((o) => (
              <span key={o.id}>{whenNY(o.eventAt).split(", ").at(-1)} · {o.fulfilment} · {o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")}</span>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
