// Track C owns this file. The public order page a buyer opens from the reply link (#/o/<draftId>).
// Phone first, no account: check the suggested order, adjust it, pick pickup or delivery, pay.
import { useCallback, useEffect, useState } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { ErrorNote, Loaded, Panel, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, useData, type CheckoutView, type Order } from "@/lib/api";
import { money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";
import { depositFor } from "../../netlify/lib/offers.mts";

export function OrderPage({ draftId }: { draftId: string }) {
  const view = useData(useCallback(() => api.checkout(draftId), [draftId]));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-3.5 py-6">
      {view.error ? (
        <div className="flex flex-col gap-3 pt-10">
          <h1 className="display m-0 text-[28px] font-normal">This order link isn't active</h1>
          <p className="m-0 text-sm text-ink-muted">Ask the business that replied to you for a new link.</p>
          {!view.error.includes("isn't active") && <ErrorNote message={view.error} onRetry={view.reload} />}
        </div>
      ) : (
        <Loaded state={view}>{(v) => (v.paid ? <Paid view={v} /> : <OrderForm view={v} onPaid={view.reload} />)}</Loaded>
      )}
      <footer className="mt-auto flex items-center gap-1.5 pt-6 text-xs text-ink-muted">
        <ProofLogo size={18} title={null} shine={false} /> Sent through Proof
      </footer>
    </main>
  );
}

function Header({ view }: { view: CheckoutView }) {
  const { request } = view;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="display m-0 text-[30px] leading-[1.1] font-normal">{view.business.name}</h1>
        {view.sandbox && <SandboxTag />}
      </div>
      <p className="m-0 text-sm text-ink-muted">
        {request.eventAt ? `Catering for your event on ${whenNY(request.eventAt)}` : "Catering for your event"}
        {request.headcount ? ` · ${request.headcount} people` : ""}
      </p>
    </div>
  );
}

function OrderForm({ view, onPaid }: { view: CheckoutView; onPaid: () => void }) {
  const { business } = view;
  // Start from the suggested order; the rest of the menu can be added at 0.
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(view.draft.items.map((i) => [i.menuItemId, i.quantity])));
  const [fulfilment, setFulfilment] = useState<Order["fulfilment"]>("pickup");
  const [showAll, setShowAll] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string>();
  const [code, setCode] = useState("");
  useEffect(() => setError(undefined), [qty, fulfilment, code]);

  const suggested = new Set(view.draft.items.map((i) => i.menuItemId));
  const shown = business.menu.filter((m) => showAll || suggested.has(m.id) || (qty[m.id] ?? 0) > 0);
  const total = business.menu.reduce((sum, m) => sum + m.priceCents * (qty[m.id] ?? 0), 0);
  const underMin = total < business.minOrderCents;
  const deposit = depositFor(business, total);

  const pay = async () => {
    setPaying(true);
    setError(undefined);
    try {
      const items = Object.entries(qty).filter(([, q]) => q > 0).map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
      const res = await api.startCheckout({ draftId: view.draftId, items, fulfilment, sandboxPay: view.sandbox, ...(view.sandbox && code.trim() && { promoCode: code.trim() }) });
      if (res.url) window.location.href = res.url;
      else onPaid();
    } catch (e) {
      setError((e as Error).message);
      setPaying(false);
    }
  };

  return (
    <>
      <Header view={view} />
      <Panel as="div" className="divide-y divide-line text-sm">
        {shown.map((m) => {
          const q = qty[m.id] ?? 0;
          return (
            <div key={m.id} className="flex items-center gap-3 p-3.5">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{m.name}</span>
                <span className="text-xs text-ink-muted">
                  {money(m.priceCents)} · serves {m.serves}{m.diets.length ? ` · ${m.diets.join(", ")}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1" role="group" aria-label={`Quantity of ${m.name}`}>
                <Button variant="glass" className="size-11 p-0 text-lg" aria-label="One fewer" disabled={q === 0} onClick={() => setQty({ ...qty, [m.id]: q - 1 })}>−</Button>
                <span className="num w-7 text-center" aria-live="polite">{q}</span>
                <Button variant="glass" className="size-11 p-0 text-lg" aria-label="One more" onClick={() => setQty({ ...qty, [m.id]: q + 1 })}>+</Button>
              </div>
            </div>
          );
        })}
        {!showAll && business.menu.length > shown.length && (
          <button type="button" className="min-h-11 w-full p-3.5 text-left text-sm underline-offset-4 hover:underline" onClick={() => setShowAll(true)}>
            See the whole menu
          </button>
        )}
      </Panel>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-medium">Pickup or delivery</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["pickup", "delivery"] as const).map((f) => (
            <label key={f} className={cn("flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border text-sm capitalize", fulfilment === f ? "border-foreground bg-surface-3 font-semibold" : "border-line")}>
              <input type="radio" name="fulfilment" value={f} checked={fulfilment === f} onChange={() => setFulfilment(f)} className="sr-only" />
              {f}
            </label>
          ))}
        </div>
        <span className="text-xs text-ink-muted">
          {fulfilment === "pickup" ? `Pick up in ${business.location.label}.` : `Delivers within ${business.deliveryRadiusMiles} mi of ${business.location.label}.`}
        </span>
      </fieldset>

      <Panel className="flex flex-col gap-1.5 p-4">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Total</span>
          <span className="num text-lg font-semibold">{money(total)}</span>
        </div>
        {deposit && (
          <>
            <div className="flex items-center justify-between text-sm">
              <span>Deposit now ({business.deposit!.percent}%)</span>
              <span className="num">{money(deposit.cents)}</span>
            </div>
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <span>Balance, billed by {business.name} before your event</span>
              <span className="num">{money(deposit.balanceCents)}</span>
            </div>
          </>
        )}
      </Panel>
      {view.sandbox ? (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">First-order code (optional)</span>
          <input
            className="min-h-11 rounded-[10px] border border-line bg-transparent px-3 uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="From an email or post"
            autoCapitalize="characters"
          />
          <span className="text-xs text-ink-muted">Sandbox: stands in for the code box on Whop's checkout.</span>
        </label>
      ) : (
        <p className="m-0 text-xs text-ink-muted">Have a first-order code? Enter it on Whop's checkout, on the next page.</p>
      )}
      {underMin && <p className="m-0 text-sm text-up">The minimum order is {money(business.minOrderCents)}.</p>}
      {error && <p role="alert" className="m-0 text-sm text-up">Payment didn't go through. {error}</p>}

      {view.canPay === false ? (
        <p className="m-0 text-sm text-ink-muted">{business.name} can't take payment online yet. Reply to their message to order.</p>
      ) : (
        <Button size="lg" className="w-full" disabled={paying || underMin || total === 0} onClick={pay}>
          {paying ? "Paying…" : `Pay ${money(deposit?.cents ?? total)}${deposit ? " deposit" : ""}${view.sandbox ? " (sandbox)" : " with Whop"}`}
        </Button>
      )}
      <p className="m-0 text-center text-xs text-ink-muted">
        {view.sandbox ? "Sandbox: no money moves." : "No account needed. Payment is handled by Whop."}
      </p>
    </>
  );
}

function Paid({ view }: { view: CheckoutView }) {
  const paid = view.paid!;
  return (
    <>
      <Header view={view} />
      <Panel className="flex flex-col gap-2 p-5">
        <h2 className="m-0 text-xl font-semibold">Paid, thank you</h2>
        <p className="m-0 text-sm">
          <span className="num">{money(paid.totalCents)}</span> · {paid.fulfilment === "pickup" ? `pickup in ${view.business.location.label}` : "delivery"}
          {view.request.eventAt ? ` · ${whenNY(view.request.eventAt)}` : ""}
        </p>
        {paid.depositCents !== undefined && (
          <p className="m-0 text-sm">
            Deposit <span className="num">{money(paid.depositCents)}</span> paid.{" "}
            {paid.balanceCents ? <>The <span className="num">{money(paid.balanceCents)}</span> balance comes from {view.business.name} through Whop before your event.</> : "The balance is paid too."}
          </p>
        )}
        {paid.promoCode && <p className="m-0 text-sm text-ink-muted">First-order code {paid.promoCode} applied.</p>}
        <p className="m-0 text-sm text-ink-muted">{view.business.name} has your order.{view.sandbox ? " (Sandbox: no money moved.)" : ""}</p>
      </Panel>
    </>
  );
}
