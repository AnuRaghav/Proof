// Track C owns this file. The catering menu: items with price, serves, notice and diets, plus business-wide rules.
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, Loaded, Page, Panel, SandboxTag, inputClass } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type MenuItem } from "@/lib/api";
import { useBusinessData } from "@/lib/business";

const dollars = (cents: number) => (cents / 100).toString();
const toCents = (s: string) => Math.round(Number(s) * 100);

/** Editable rows for a business's catering menu. Used here and in Setup step 3. */
export function MenuEditor({ business, onSaved }: { business: Business; onSaved: (b: Business) => void }) {
  const [rows, setRows] = useState(business.menu);
  const [saving, setSaving] = useState(false);
  useEffect(() => setRows(business.menu), [business]);

  const set = (i: number, patch: Partial<MenuItem>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const bad = rows.find((r) => !r.name.trim() || !(r.priceCents > 0) || !(r.serves > 0));

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.updateBusiness(business.id, { menu: rows.map((r) => ({ ...r, name: r.name.trim() })) });
      onSaved(saved);
      toast.success("Menu saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && <p className="m-0 text-sm text-ink-muted">No items yet. Add the trays and packages you cater.</p>}
      {rows.map((row, i) => (
        <Panel key={row.id} as="div" className="grid gap-3 p-3.5 sm:grid-cols-[2fr_1fr_1fr_1fr_2fr_auto] sm:items-end">
          <Field label="Item"><input className={inputClass} value={row.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Bagel breakfast for 12" /></Field>
          <Field label="Price ($)"><input className={inputClass} inputMode="decimal" type="number" min="0" step="0.01" value={dollars(row.priceCents)} onChange={(e) => set(i, { priceCents: toCents(e.target.value) })} /></Field>
          <Field label="Serves"><input className={inputClass} type="number" min="1" value={row.serves} onChange={(e) => set(i, { serves: Number(e.target.value) })} /></Field>
          <Field label="Notice (h)"><input className={inputClass} type="number" min="0" value={row.noticeHours} onChange={(e) => set(i, { noticeHours: Number(e.target.value) })} /></Field>
          <Field label="Diets"><input className={inputClass} value={row.diets.join(", ")} onChange={(e) => set(i, { diets: e.target.value.split(",").map((d) => d.trim()).filter(Boolean) })} placeholder="vegetarian, gluten-free" /></Field>
          <Button variant="ghost" className="size-11 p-0" aria-label={`Remove ${row.name || "item"}`} onClick={() => setRows((r) => r.filter((_, j) => j !== i))}>
            <HugeiconsIcon icon={Delete02Icon} className="size-5" />
          </Button>
        </Panel>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="glass" className="min-h-11" onClick={() => setRows((r) => [...r, { id: `item-${crypto.randomUUID().slice(0, 8)}`, name: "", priceCents: 0, serves: 10, noticeHours: business.minNoticeHours, diets: [] }])}>
          Add item
        </Button>
        <Button className="min-h-11" disabled={saving || Boolean(bad)} onClick={save}>{saving ? "Saving…" : "Save menu"}</Button>
        {bad && <span className="text-xs text-ink-muted">Every item needs a name, a price and how many it serves.</span>}
      </div>
    </div>
  );
}

/** Minimum order, delivery radius, notice and blocked dates. Used here and in Setup steps 2 and 4. */
export function RulesEditor({ business, onSaved, only }: { business: Business; onSaved: (b: Business) => void; only?: "radius" | "rules" }) {
  const [minOrder, setMinOrder] = useState(dollars(business.minOrderCents));
  const [radius, setRadius] = useState(String(business.deliveryRadiusMiles));
  const [notice, setNotice] = useState(String(business.minNoticeHours));
  const [blocked, setBlocked] = useState(business.blockedDates);
  const [newDate, setNewDate] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setMinOrder(dollars(business.minOrderCents));
    setRadius(String(business.deliveryRadiusMiles));
    setNotice(String(business.minNoticeHours));
    setBlocked(business.blockedDates);
  }, [business]);

  const save = async () => {
    setSaving(true);
    try {
      const patch = only === "radius"
        ? { deliveryRadiusMiles: Number(radius) }
        : { minOrderCents: toCents(minOrder), minNoticeHours: Number(notice), blockedDates: [...blocked].sort(), ...(only ? {} : { deliveryRadiusMiles: Number(radius) }) };
      onSaved(await api.updateBusiness(business.id, patch));
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {only !== "rules" && <Field label="Delivers within (miles)"><input className={inputClass} type="number" min="0" step="0.5" value={radius} onChange={(e) => setRadius(e.target.value)} /></Field>}
        {only !== "radius" && (
          <>
            <Field label="Minimum order ($)"><input className={inputClass} type="number" min="0" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} /></Field>
            <Field label="Notice needed (hours)" hint="Catering is usually booked about a week ahead."><input className={inputClass} type="number" min="0" value={notice} onChange={(e) => setNotice(e.target.value)} /></Field>
          </>
        )}
      </div>
      {only !== "radius" && (
        <Field label="Blocked dates" hint="Days you can't take catering.">
          <div className="flex flex-wrap items-center gap-2">
            {blocked.map((d) => (
              <button key={d} type="button" className="num min-h-11 rounded-[10px] bg-neutral-bg px-3 text-xs" onClick={() => setBlocked((b) => b.filter((x) => x !== d))} aria-label={`Unblock ${d}`}>
                {d} ✕
              </button>
            ))}
            <input className={`${inputClass} w-auto`} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} aria-label="Date to block" />
            <Button variant="glass" className="min-h-11" disabled={!newDate || blocked.includes(newDate)} onClick={() => { setBlocked((b) => [...b, newDate]); setNewDate(""); }}>Block</Button>
          </div>
        </Field>
      )}
      <div><Button className="min-h-11" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</Button></div>
    </div>
  );
}

export function Menu() {
  const business = useBusinessData(api.business);
  return (
    <Page title="Catering menu" about="Trays and packages with price, serves, notice needed and diets. Proof sizes every suggested order from this menu.">
      <Loaded state={business}>
        {(b) => (
          <>
            {b.sandbox && <div><SandboxTag /></div>}
            <MenuEditor business={b} onSaved={business.reload} />
            <h2 className="label m-0 mt-2 font-normal">For every order</h2>
            <Panel className="p-4"><RulesEditor business={b} onSaved={business.reload} /></Panel>
          </>
        )}
      </Loaded>
    </Page>
  );
}
