// Track C owns this file. Setup as six steps (design/brief-catering-requests.md, "Setup").
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, Loaded, Page, Panel, Pill, SandboxTag, inputClass } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type BusinessUpdate } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { cn } from "@/lib/utils";
import { MenuEditor, RulesEditor } from "@/screens/Menu";

const steps = ["What you make", "Location and delivery", "Catering menu", "Minimums and dates", "Payouts (Whop)", "Deposits and codes", "Alerts", "Social accounts"] as const;

/** Which steps look complete, so the owner sees what's left. */
const complete = (b: Business) => [
  b.cuisines.length > 0,
  Boolean(b.location.label),
  b.menu.length > 0,
  b.minNoticeHours > 0,
  Boolean(b.whopCompanyId),
  Boolean(b.deposit || b.promoCodes?.length),
  Boolean(b.ownerPhone),
  Object.values(b.socials ?? {}).some(Boolean),
];

export function Setup() {
  const business = useBusinessData(api.business);
  const [step, setStep] = useState(0);
  return (
    <Page title="Setup" about="What the business makes, where it delivers, its menu, minimums and dates, payouts through Whop, and alerts." action={<NewBusiness />}>
      <Loaded state={business}>
        {(b) => {
          const done = complete(b);
          return (
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <ol className="m-0 flex list-none flex-col gap-1 p-0">
                {steps.map((label, i) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => setStep(i)}
                      aria-current={step === i ? "step" : undefined}
                      className={cn("flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm", step === i ? "bg-ink font-semibold text-on-ink" : "hover:bg-accent")}
                    >
                      <span className="num w-4">{i + 1}</span>
                      <span className="flex-1">{label}</span>
                      {done[i] && <span aria-label="done">✓</span>}
                    </button>
                  </li>
                ))}
              </ol>
              <Panel className="flex flex-col gap-4 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="m-0 text-lg font-semibold">{steps[step]}</h2>
                  {b.sandbox && <SandboxTag />}
                </div>
                <StepBody step={step} business={b} onSaved={business.reload} />
                <div className="flex gap-2 border-t border-line pt-3">
                  <Button variant="ghost" className="min-h-11" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
                  <Button variant="glass" className="min-h-11" disabled={step === steps.length - 1} onClick={() => setStep(step + 1)}>Next step</Button>
                </div>
              </Panel>
            </div>
          );
        }}
      </Loaded>
    </Page>
  );
}

function StepBody({ step, business, onSaved }: { step: number; business: Business; onSaved: () => void }) {
  const { refresh } = useBusiness();
  const saved = () => { onSaved(); void refresh(); };
  if (step === 0) return <WhatYouMake business={business} onSaved={saved} />;
  if (step === 1) return <Location business={business} onSaved={saved} />;
  if (step === 2) return <MenuEditor business={business} onSaved={saved} />;
  if (step === 3) return <RulesEditor business={business} onSaved={saved} only="rules" />;
  if (step === 4) return <Whop business={business} onSaved={saved} />;
  if (step === 5) return <Offers business={business} onSaved={saved} />;
  if (step === 6) return <Alerts business={business} onSaved={saved} />;
  return <Socials business={business} onSaved={saved} />;
}

/** A small form: local state for the fields, one Save that sends a partial update. */
function useSave(business: Business, onSaved: () => void) {
  const [saving, setSaving] = useState(false);
  const save = async (patch: BusinessUpdate) => {
    setSaving(true);
    try {
      await api.updateBusiness(business.id, patch);
      toast.success("Saved");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return { saving, save };
}

function SaveButton({ saving, onClick, disabled }: { saving: boolean; onClick: () => void; disabled?: boolean }) {
  return <div><Button className="min-h-11" disabled={saving || disabled} onClick={onClick}>{saving ? "Saving…" : "Save"}</Button></div>;
}

function WhatYouMake({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [name, setName] = useState(business.name);
  const [cuisines, setCuisines] = useState(business.cuisines.join(", "));
  useEffect(() => { setName(business.name); setCuisines(business.cuisines.join(", ")); }, [business]);
  const { saving, save } = useSave(business, onSaved);
  return (
    <>
      <Field label="Business name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="What you make" hint="Comma-separated. Matching uses these words: bakery, cakes, sushi, boba, breakfast…">
        <input className={inputClass} value={cuisines} onChange={(e) => setCuisines(e.target.value)} placeholder="bakery, cakes, coffee" />
      </Field>
      <SaveButton saving={saving} disabled={!name.trim()} onClick={() => save({ name: name.trim(), cuisines: cuisines.split(",").map((c) => c.trim().toLowerCase()).filter(Boolean) })} />
    </>
  );
}

function Location({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [label, setLabel] = useState(business.location.label);
  const [lat, setLat] = useState(String(business.location.lat));
  const [lng, setLng] = useState(String(business.location.lng));
  useEffect(() => { setLabel(business.location.label); setLat(String(business.location.lat)); setLng(String(business.location.lng)); }, [business]);
  const { saving, save } = useSave(business, onSaved);
  const valid = label.trim() && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 && lat !== "" && lng !== "";
  return (
    <>
      <Field label="Neighbourhood"><input className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Union Square" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Latitude" hint="From your shop's Google Maps link."><input className={inputClass} inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
        <Field label="Longitude"><input className={inputClass} inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
      </div>
      <SaveButton saving={saving} disabled={!valid} onClick={() => save({ location: { label: label.trim(), lat: Number(lat), lng: Number(lng) } })} />
      <div className="border-t border-line pt-3"><RulesEditor business={business} onSaved={onSaved} only="radius" /></div>
    </>
  );
}

function Whop({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [id, setId] = useState(business.whopCompanyId ?? "");
  useEffect(() => setId(business.whopCompanyId ?? ""), [business]);
  const { saving, save } = useSave(business, onSaved);
  const valid = id === "" || /^biz_\w+$/.test(id.trim());
  return (
    <>
      <div className="flex items-center gap-2 text-sm">
        Status: {business.whopCompanyId ? <Pill tone="done">connected</Pill> : <Pill tone="needs">not connected</Pill>}
      </div>
      <p className="m-0 text-sm text-ink-muted">
        Buyers pay through Whop and Whop pays you out to your bank. Set up Whop Payments in your Whop dashboard (Balances), then paste your
        business id here. Until it's connected, buyers can't pay {business.sandbox ? "(sandbox businesses use a sandbox Pay button)" : "on your order pages"}.
      </p>
      <Field label="Whop business id" hint="Starts with biz_">
        <input className={inputClass} value={id} onChange={(e) => setId(e.target.value)} placeholder="biz_…" aria-invalid={!valid} />
      </Field>
      <SaveButton saving={saving} disabled={!valid} onClick={() => save({ whopCompanyId: id.trim() })} />
    </>
  );
}

/** Deposits on big orders (balance billed later with a Whop invoice) and first-order codes made in Whop. */
function Offers({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [percent, setPercent] = useState(String(business.deposit?.percent ?? ""));
  const [from, setFrom] = useState(business.deposit ? String(business.deposit.fromCents / 100) : "");
  const [off, setOff] = useState(String(business.promoCodes?.[0]?.percentOff ?? ""));
  useEffect(() => {
    setPercent(String(business.deposit?.percent ?? ""));
    setFrom(business.deposit ? String(business.deposit.fromCents / 100) : "");
    setOff(String(business.promoCodes?.[0]?.percentOff ?? ""));
  }, [business]);
  const { saving, save } = useSave(business, onSaved);
  const pct = Number(percent || 0);
  const fromCents = Math.round(Number(from || 0) * 100);
  const offPct = Number(off || 0);
  const validDeposit = percent === "" || (Number.isInteger(pct) && pct >= 1 && pct <= 99 && Number.isFinite(fromCents) && fromCents >= 0);
  const validOff = Number.isInteger(offPct) && offPct >= 0 && offPct <= 50;
  return (
    <>
      <p className="m-0 text-sm text-ink-muted">
        Big orders can pay a deposit up front. When you're ready, tap "Bill the balance" on the order: Whop charges the card the buyer saved
        the day before the event, or emails them an invoice. Leave the percent empty to take the whole order at once.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Deposit (%)" hint="1 to 99. Empty: no deposits.">
          <input className={inputClass} inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="25" aria-invalid={!validDeposit} />
        </Field>
        <Field label="For orders from ($)" hint="Smaller orders pay in full.">
          <input className={inputClass} inputMode="decimal" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="250" disabled={percent === ""} />
        </Field>
      </div>
      <div className="border-t border-line pt-3" />
      <p className="m-0 text-sm text-ink-muted">
        A first-order discount brings in new buyers. Proof makes one code for lead emails and one for your posts{business.sandbox ? "" : " in your Whop account"},
        and adds it to new drafts. Buyers type it on Whop's checkout, so Earnings shows which channel won each order. 0 turns the codes off.
      </p>
      <Field label="First-order discount (%)" hint="0 to 50.">
        <input className={inputClass} inputMode="numeric" value={off} onChange={(e) => setOff(e.target.value)} placeholder="10" aria-invalid={!validOff} />
      </Field>
      {business.promoCodes?.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
          {business.promoCodes.map((p) => (
            <li key={p.code} className="flex flex-wrap items-center gap-2">
              <code className="num rounded-[6px] bg-neutral-bg px-1.5 py-0.5">{p.code}</code>
              <span className="text-ink-muted">{p.channel === "leads" ? "in lead emails" : "in your posts"}, {p.percentOff}% off</span>
              {p.whopId ? <Pill tone="done">in Whop</Pill> : business.sandbox ? <SandboxTag /> : <Pill tone="needs">not in Whop yet</Pill>}
            </li>
          ))}
        </ul>
      ) : null}
      <SaveButton
        saving={saving}
        disabled={!validDeposit || !validOff}
        onClick={() => save({ deposit: percent === "" ? null : { percent: pct, fromCents }, firstOrderPercentOff: offPct })}
      />
    </>
  );
}

function Alerts({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [phone, setPhone] = useState(business.ownerPhone ?? "");
  useEffect(() => setPhone(business.ownerPhone ?? ""), [business]);
  const { saving, save } = useSave(business, onSaved);
  const valid = phone === "" || /^\+\d{8,15}$/.test(phone.replace(/[\s()-]/g, ""));
  return (
    <>
      <p className="m-0 text-sm text-ink-muted">
        New requests show on the Inbox. Once Whop is connected, you also get a push notification in the Whop app for new requests, new event
        leads, paid orders and disputes. Only your team gets these. With a phone here, Proof also texts you each new request with a code:
        reply YES and the code to approve the drafted reply, NO to decline, or LIST to see what's waiting.
      </p>
      <Field label="Phone for text alerts and approvals" hint="With country code, e.g. +1 212 555 0100. Proof only answers texts from this number.">
        <input className={inputClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!valid} />
      </Field>
      <SaveButton saving={saving} disabled={!valid} onClick={() => save({ ownerPhone: phone.replace(/[\s()-]/g, "") })} />
    </>
  );
}

const SOCIALS = [
  { key: "instagram", label: "Instagram", placeholder: "@yourshop" },
  { key: "facebook", label: "Facebook Page", placeholder: "facebook.com/yourshop" },
  { key: "x", label: "X", placeholder: "@yourshop" },
  { key: "threads", label: "Threads", placeholder: "@yourshop" },
] as const;

/** The business's own accounts: where Promote drafts posts for, and what String reads so posts don't repeat. */
function Socials({ business, onSaved }: { business: Business; onSaved: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...business.socials }));
  useEffect(() => setValues({ ...business.socials }), [business]);
  const { saving, save } = useSave(business, onSaved);
  return (
    <>
      <p className="m-0 text-sm text-ink-muted">
        Promote drafts posts for these accounts, and String reads their public posts so new ones don't repeat them. Proof never posts for you:
        you approve each post and post it yourself. Leave them all empty to get drafts for Instagram and Facebook.
      </p>
      {SOCIALS.map((f) => (
        <Field key={f.key} label={f.label}>
          <input className={inputClass} value={values[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
        </Field>
      ))}
      <SaveButton saving={saving} onClick={() => save({ socials: Object.fromEntries(SOCIALS.map((f) => [f.key, (values[f.key] ?? "").trim()]).filter(([, v]) => v)) })} />
    </>
  );
}

function NewBusiness() {
  const { setBusinessId, refresh } = useBusiness();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="glass"
      className="min-h-11"
      disabled={busy}
      onClick={async () => {
        const name = window.prompt("Business name");
        if (!name?.trim()) return;
        setBusy(true);
        try {
          const b = await api.createBusiness({ name: name.trim() });
          await refresh();
          setBusinessId(b.id);
          toast.success(`${b.name} created`);
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      New business
    </Button>
  );
}
