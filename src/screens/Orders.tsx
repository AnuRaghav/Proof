// Track C owns this file. Upcoming orders, a calendar of the next four weeks, and the prep sheet for a day.
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type Order } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { foundWhere, money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";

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
  return (
    <Loaded state={business}>
      {(b) => (
        <Page title="Orders" about={`Paid catering orders, the next four weeks, and the ${sheetName(b).toLowerCase()} for a day.`}>
          <Loaded state={orders}>{({ orders: list }) => <OrdersBody orders={list} business={b} />}</Loaded>
        </Page>
      )}
    </Loaded>
  );
}

/** "Bake sheet" for bakeries, "Prep sheet" for everyone else. */
const sheetName = (b: Business) => (b.cuisines.includes("bakery") ? "Bake sheet" : "Prep sheet");

function OrdersBody({ orders, business }: { orders: Order[]; business: Business }) {
  const today = nyDay(new Date().toISOString());
  const live = orders.filter((o) => o.status !== "refunded");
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
            {upcoming.map((o) => <OrderRow key={o.id} order={o} name={name} onPick={() => setDay(nyDay(o.eventAt))} />)}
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
            {past.map((o) => <OrderRow key={o.id} order={o} name={name} />)}
          </Panel>
        </section>
      )}
    </>
  );
}

function OrderRow({ order: o, name, onPick }: { order: Order; name: (id: string) => string; onPick?: () => void }) {
  return (
    <div className="flex flex-col gap-1 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {onPick ? <button type="button" className="min-h-6 font-semibold underline-offset-4 hover:underline" onClick={onPick}>{whenNY(o.eventAt)}</button> : <strong>{whenNY(o.eventAt)}</strong>}
        <Pill tone={o.status === "paid" ? "done" : "neutral"}>{o.status}</Pill>
        {o.sandbox && <SandboxTag />}
      </div>
      <span>{o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")}</span>
      <span className="text-ink-muted">
        {o.fulfilment} · <span className="num">{money(o.totalCents)}</span> · found {foundWhere[o.source]}
      </span>
      {o.whopUserId && <MessageBuyer order={o} />}
    </div>
  );
}

/** The owner's own message to the buyer, sent through Whop chat. Typing and sending it is the owner's approval. */
function MessageBuyer({ order }: { order: Order }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await api.messageBuyer({ businessId: order.businessId, orderId: order.id, text: text.trim() });
      setText("");
      toast.success("Sent to the buyer on Whop.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-1 flex gap-2">
      <input
        aria-label="Message the buyer"
        placeholder="Message the buyer on Whop"
        className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-transparent px-2"
        value={text}
        maxLength={5000}
        onChange={(e) => setText(e.target.value)}
      />
      <Button variant="glass" className="min-h-11" disabled={busy || !text.trim()} onClick={send}>Send</Button>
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
