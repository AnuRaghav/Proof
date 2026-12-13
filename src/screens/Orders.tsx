// Track C owns this file. Upcoming orders, a calendar of the next four weeks, and the prep sheet for a day.
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useMemo, useState } from "react";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { api, type Business, type Order } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { foundWhere, money, whenNY } from "@/lib/format";
import { balanceLine } from "@/lib/orders";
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

      {refunded.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Refunded</h2>
          <Panel as="div" className="divide-y divide-line">
            {refunded.map((o) => <OrderRow key={o.id} order={o} name={name} />)}
          </Panel>
        </section>
      )}
    </>
  );
}

/** One order in a list. Tapping it opens the order page, with its details, money actions and messages. */
function OrderRow({ order: o, name, onPick }: { order: Order; name: (id: string) => string; onPick?: () => void }) {
  const balance = balanceLine(o);
  return (
    <div className="flex items-stretch">
      <a href={`#/orders/${encodeURIComponent(o.id)}`} className="flex min-w-0 flex-1 flex-col gap-1 p-4 text-sm text-foreground no-underline hover:bg-accent">
        <span className="flex flex-wrap items-center gap-2">
          <strong>{whenNY(o.eventAt)}</strong>
          <Pill tone={o.status === "paid" ? "done" : "neutral"}>{o.status}</Pill>
          {o.dispute && <Pill tone="needs">disputed</Pill>}
          {o.promo && <Pill tone="neutral">code {o.promo.code}</Pill>}
          {o.sandbox && <SandboxTag />}
        </span>
        <span>{o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")}</span>
        <span className="text-ink-muted">
          {o.fulfilment} · <span className="num">{money(o.totalCents)}</span> · found {foundWhere[o.source]}
        </span>
        {balance && <span className={cn(o.deposit?.balance.status === "past_due" ? "text-up" : "text-ink-muted")}>{balance}</span>}
        {(o.refundedCents ?? 0) > 0 && <span className="text-ink-muted">Refunded <span className="num">{money(o.refundedCents!)}</span></span>}
      </a>
      {onPick && (
        <button type="button" onClick={onPick} className="min-h-11 shrink-0 border-l border-line px-3 text-xs text-ink-muted hover:bg-accent" aria-label={`Show ${whenNY(o.eventAt)} on the calendar`}>
          Day
        </button>
      )}
      <span aria-hidden className="flex items-center pr-3 text-ink-muted">
        <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
      </span>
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
