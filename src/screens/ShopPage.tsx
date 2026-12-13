// The business's own order page (#/b/<id>?ad=…), where its ads send buyers. Public, phone first, no account.
// Pick a date and the food, then pay on the usual order page (#/o/<draftId>).
import { useCallback, useState } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { Field, Loaded, Panel, SandboxTag, inputClass } from "@/components/parts";
import { WhopBadge, WhopTrust } from "@/components/WhopTrust";
import { Button } from "@/components/ui/button";
import { api, useData, type ShopView } from "@/lib/api";
import { money } from "@/lib/format";

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export function ShopPage({ businessId, adId }: { businessId: string; adId?: string }) {
  const view = useData(useCallback(() => api.shop(businessId, adId), [businessId, adId]));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-3.5 py-6">
      {view.error ? (
        <div className="flex flex-col gap-2 pt-10">
          <h1 className="display m-0 text-[28px] font-normal">This order page isn't active</h1>
          <p className="m-0 text-sm text-ink-muted">Ask the business for its current link.</p>
        </div>
      ) : (
        <Loaded state={view}>{(v) => <ShopForm view={v} adId={adId} />}</Loaded>
      )}
      <footer className="mt-auto flex items-center gap-1.5 pt-6 text-xs text-ink-muted">
        <ProofLogo size={18} title={null} shine={false} /> Ordering through Proof
      </footer>
    </main>
  );
}

function ShopForm({ view, adId }: { view: ShopView; adId?: string }) {
  const { business } = view;
  // The first day whose noon is at least the notice time away (the server checks the exact time too).
  const ready = new Date(Date.now() + business.minNoticeHours * 3_600_000);
  const readyDay = ready.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const readyHour = Number(ready.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", hour12: false }));
  const earliest = readyHour < 12 ? readyDay : addDays(readyDay, 1);
  const [date, setDate] = useState(earliest);
  const [time, setTime] = useState("12:00");
  const [headcount, setHeadcount] = useState("");
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries((view.suggested ?? []).map((i) => [i.menuItemId, i.quantity])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const total = business.menu.reduce((sum, m) => sum + m.priceCents * (qty[m.id] ?? 0), 0);
  const blocked = business.blockedDates.includes(date);
  const tooSoon = date < earliest;
  const underMin = total < business.minOrderCents;

  const next = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const items = Object.entries(qty).filter(([, q]) => q > 0).map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
      const n = Number(headcount);
      const { draftId } = await api.startShopOrder({ businessId: business.id, adId, eventDate: date, eventTime: time, items, ...(Number.isInteger(n) && n > 0 && { headcount: n }) });
      window.location.hash = `#/o/${draftId}`;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="display m-0 text-[30px] leading-[1.1] font-normal">{business.name}</h1>
          {view.sandbox && <SandboxTag />}
        </div>
        <WhopBadge sandbox={view.sandbox} className="w-fit" />
        <p className="m-0 text-sm text-ink-muted">
          Catering from {business.location.label}. Order {business.minNoticeHours >= 24 ? `${Math.ceil(business.minNoticeHours / 24)} days` : `${business.minNoticeHours} hours`} ahead
          {business.minOrderCents > 0 ? `, ${money(business.minOrderCents)} minimum` : ""}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input type="date" className={inputClass} min={earliest} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Time">
          <input type="time" className={inputClass} value={time} step={900} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="How many people (optional)" className="col-span-2">
          <input type="number" inputMode="numeric" min={1} className={inputClass} value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
        </Field>
      </div>
      {blocked && <p className="m-0 text-sm text-up">{business.name} isn't taking catering that day. Pick another date.</p>}

      <Panel as="div" className="divide-y divide-line text-sm">
        {business.menu.map((m) => {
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
      </Panel>

      <Panel className="flex items-center justify-between p-4">
        <span className="font-semibold">Total</span>
        <span className="num text-lg font-semibold">{money(total)}</span>
      </Panel>
      {total > 0 && underMin && <p className="m-0 text-sm text-up">The minimum order is {money(business.minOrderCents)}.</p>}
      {error && <p role="alert" className="m-0 text-sm text-up">{error}</p>}
      <WhopTrust shop={business.name} sandbox={view.sandbox} />
      <Button size="lg" disabled={busy || total === 0 || underMin || blocked || tooSoon} onClick={next}>
        {busy ? "One moment…" : "Continue to pay with Whop"}
      </Button>
    </>
  );
}
