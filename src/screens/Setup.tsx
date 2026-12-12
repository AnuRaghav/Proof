import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, CashierIcon, LockIcon, Search01Icon, Tick02Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { useForm } from "@tanstack/react-form";
import { AnimatePresence, motion } from "motion/react";
import { RadioGroup as RadioPrimitive } from "radix-ui";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Backdrop, ErrorNote, LoadingRows, Panel } from "@/components/parts";
import { ProofLogo } from "@/components/ProofLogo";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api, useData, type CatalogItem, type ShopState } from "@/lib/api";
import { t } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { UpdateSchema } from "../../netlify/lib/schema.mts";
import { shopTypeList, typeLabel } from "@/screens/shopTypes";

const go = (path: string) => (window.location.hash = path);

/* ---------- Full-screen steps (phone design, centred on desktop) ---------- */

function StepScreen({ step, back, children }: { step: number; back: string; children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-dvh max-w-[430px] flex-col px-5 pt-3.5 pb-[calc(24px+env(safe-area-inset-bottom))]">
      <Backdrop strong />
      <header className="flex h-11 items-center justify-between">
        <a href={`#${back}`} aria-label="Back" className="glass -ml-1 flex size-11 items-center justify-center rounded-full text-foreground">
          <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
        </a>
        <div role="img" aria-label={`Step ${step} of 3`} className="glass flex h-8 items-center gap-1.5 rounded-2xl px-3">
          {[1, 2, 3].map((n) => (
            <span key={n} className={cn("h-2 rounded", n < step ? "w-[22px] bg-awning" : n === step ? "w-[22px] bg-ink" : "w-2 bg-[rgba(241,230,212,0.25)]")} />
          ))}
        </div>
        <div className="w-[34px]" />
      </header>
      {children}
    </div>
  );
}

function StepTitle({ title, text }: { title: string; text: string }) {
  return (
    <>
      <h1 className="display m-0 mt-5 text-[32px] leading-[1.1] tracking-[-0.01em]">{title}</h1>
      <p className="m-0 mt-2 text-[15px] leading-[1.45] text-ink-muted">{text}</p>
    </>
  );
}

function CardTick() {
  return (
    <span aria-hidden className="absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-full bg-awning text-white">
      <HugeiconsIcon icon={Tick02Icon} className="size-3" strokeWidth={3} />
    </span>
  );
}

const cardClass =
  "relative flex flex-col items-start justify-between rounded-[20px] border bg-surface-2 p-3 text-left text-foreground transition-colors duration-[var(--dur-micro)] outline-none border-line data-[state=checked]:border-2 data-[state=checked]:border-ink data-[state=checked]:bg-surface-3 hover:enabled:bg-surface-3 focus-visible:ring-2 focus-visible:ring-awning disabled:cursor-not-allowed disabled:opacity-60";

export function SetupType() {
  const [type, setType] = useState("bakery");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await api.updateShop({ type: "bakery" });
      go("/setup/register");
    } catch (e) {
      toast.error((e as Error).message);
      setSaving(false);
    }
  };
  return (
    <StepScreen step={1} back="/setup">
      <StepTitle title="What kind of shop do you run?" text="We'll set up the right items, units and signals. The sandbox demo is a bakery; other shop types are coming." />
      <RadioPrimitive.Root value={type} onValueChange={setType} aria-label="Type of shop" className="glass mt-[18px] grid grid-cols-2 gap-2 rounded-[28px] p-2">
        {shopTypeList.map((s) => (
          <RadioPrimitive.Item key={s.id} value={s.id} disabled={s.id !== "bakery"} className={cn(cardClass, "h-20", s.id === "other" && "border-[1.5px] border-dashed border-[rgba(241,230,212,0.3)] bg-surface-1")}>
            <span className="flex items-center gap-2 text-[15px] font-semibold">
              <span aria-hidden className={cn("flex size-[30px] shrink-0 items-center justify-center rounded-full", type === s.id ? "bg-ink text-espresso" : "bg-neutral-bg")}>
                <HugeiconsIcon icon={s.icon} className="size-[17px]" />
              </span>
              {s.name}
            </span>
            <span className="text-xs text-ink-muted">{s.id === "bakery" ? s.note : "Coming soon"}</span>
            <RadioPrimitive.Indicator asChild><CardTick /></RadioPrimitive.Indicator>
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
      <div className="mt-auto pt-6">
        <Button size="lg" className="w-full" onClick={save} disabled={saving}>
          {saving ? "Saving…" : `Continue as a ${typeLabel("bakery").toLowerCase()}`}
        </Button>
      </div>
    </StepScreen>
  );
}

const registers = [
  { id: "sandbox", name: "Sandbox register", note: "Demo bakery", mark: "Sb" },
  { id: "square", name: "Square", note: "Coming soon", mark: "S" },
  { id: "toast", name: "Toast", note: "Coming soon", mark: "T" },
  { id: "clover", name: "Clover", note: "Coming soon", mark: "C" },
  { id: "file", name: "Sales file", note: "Coming soon", mark: "" },
];

export function SetupRegister() {
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState("sandbox");
  const shown = registers.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <StepScreen step={2} back="/setup/type">
      <div aria-hidden className="mt-[18px] flex items-center gap-2.5">
        <div className="glass flex size-14 items-center justify-center rounded-[18px]">
          <HugeiconsIcon icon={CashierIcon} className="size-7" />
        </div>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" strokeDasharray="2 4"><path d="M3 12h18" /></svg>
        <div className="flex size-14 items-center justify-center rounded-[18px] bg-mustard">
          <ProofLogo size={40} title={null} shine={false} colors={{ dough: "#F2C46D", pan: "#2A1A12" }} />
        </div>
      </div>
      <StepTitle title="Connect your register" text="Proof learns your normal days from what you've sold before." />
      <label className="glass relative mt-[18px] flex h-12 items-center gap-2.5 rounded-3xl px-4">
        <HugeiconsIcon icon={Search01Icon} className="size-[18px] text-ink-muted" />
        <span className="sr-only">Search registers</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for your register" className="flex-1 border-0 bg-transparent text-[15px] outline-none placeholder:text-ink-muted" />
      </label>
      <div className="mt-[18px] text-[13px] font-semibold text-ink-muted">Available for the demo</div>
      {shown.length === 0 ? (
        <p className="m-0 mt-2.5 text-sm text-ink-muted">No register called "{query}". Try the sandbox register for now.</p>
      ) : (
        <RadioPrimitive.Root value={choice} onValueChange={setChoice} aria-label="Your register" className="glass mt-2.5 grid grid-cols-2 gap-2.5 rounded-[28px] p-2">
          {shown.map((r) => (
            <RadioPrimitive.Item key={r.id} value={r.id} disabled={r.id !== "sandbox"} className={cn(cardClass, "h-[84px] px-3.5", r.id === "file" && "border-[1.5px] border-dashed border-[rgba(241,230,212,0.3)] bg-surface-1")}>
              <span aria-hidden className={cn("num flex size-[30px] items-center justify-center rounded-full text-[13px]", choice === r.id ? "bg-ink text-espresso" : "bg-neutral-bg")}>
                {r.mark || <HugeiconsIcon icon={Upload01Icon} className="size-3.5" />}
              </span>
              <span>
                <span className="block text-[15px] font-semibold">{r.name}</span>
                <span className="block text-xs text-ink-muted">{r.note}</span>
              </span>
              <RadioPrimitive.Indicator asChild><CardTick /></RadioPrimitive.Indicator>
            </RadioPrimitive.Item>
          ))}
        </RadioPrimitive.Root>
      )}
      <div className="mt-3.5 flex items-center gap-2 text-[13px] font-medium text-down">
        <HugeiconsIcon icon={LockIcon} className="size-4" /> Read-only. Never touches prices or payments.
      </div>
      <div className="mt-auto flex flex-col gap-1 pt-6">
        <Button asChild size="lg" className="w-full">
          <a href="#/setup/register/sandbox" className="no-underline">Continue with the sandbox</a>
        </Button>
        <a href="#/" className="flex h-11 items-center justify-center text-[15px] font-medium text-ink-muted no-underline">I'll do this later</a>
      </div>
    </StepScreen>
  );
}

export function SandboxConnect() {
  const [phase, setPhase] = useState<"ask" | "working" | "done">("ask");
  const [result, setResult] = useState<ShopState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setPhase("working");
    setError(null);
    try {
      setResult(await api.updateShop({ register: "sandbox" }));
      setPhase("done");
    } catch (e) {
      setError((e as Error).message);
      setPhase("ask");
    }
  };
  return (
    <StepScreen step={2} back="/setup/register">
      <AnimatePresence mode="wait" initial={false}>
        {phase === "ask" && (
          <motion.div key="ask" exit={{ opacity: 0 }} transition={t.exit()} className="flex flex-1 flex-col">
            <StepTitle title="Connect the sandbox register" text="A practice register for one demo Union Square bakery, with eight weeks of made-up sales. No real shop's data is in it." />
            <Panel className="mt-[18px] rounded-[22px] p-4">
              <h2 className="m-0 text-[15px] font-semibold">Proof will read</h2>
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0 text-sm">
                {["Your items and their units", "Sales by day for each item", "Customers by hour"].map((x) => (
                  <li key={x} className="flex items-center gap-2"><HugeiconsIcon icon={Tick02Icon} className="size-4 text-down" strokeWidth={2.5} />{x}</li>
                ))}
              </ul>
              <h2 className="m-0 mt-4 text-[15px] font-semibold">Proof can't</h2>
              <p className="m-0 mt-1 text-sm text-ink-muted">Change prices, take payments or see customers' details.</p>
            </Panel>
            {error && <p role="alert" className="m-0 mt-3 text-sm text-up">Couldn't connect: {error}</p>}
            <div className="mt-auto pt-6">
              <Button size="lg" className="w-full" onClick={connect}>Allow read-only access</Button>
            </div>
          </motion.div>
        )}
        {phase === "working" && (
          <motion.div key="working" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t.enter()} className="flex flex-1 flex-col items-center justify-center gap-4 text-center" aria-live="polite">
            <ProofLogo size={96} state="thinking" title="Connecting" />
            <p className="m-0 text-[15px]">Connecting and reading sales…</p>
          </motion.div>
        )}
        {phase === "done" && result && (
          <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t.enter()} className="flex flex-1 flex-col" aria-live="polite">
            <div className="mt-6"><ProofLogo size={80} state="ready" title="Connected" /></div>
            <StepTitle title="Sandbox register connected" text={`Proof read ${result.catalog.length} items and ${result.importedDays} days of sales. Tomorrow's sheet now has amounts.`} />
            <Panel className="mt-[18px] rounded-[22px] pt-1">
              {result.catalog.map((item) => (
                <div key={item.id} className="flex h-10 items-center justify-between border-t border-line px-3.5 text-sm first:border-t-0">
                  <span className="font-medium">{item.name}</span>
                  <span className="num text-[13px] text-ink-muted">{item.last7} {item.unit} last 7 days</span>
                </div>
              ))}
            </Panel>
            <div className="mt-auto pt-6">
              <Button asChild size="lg" className="w-full"><a href="#/setup/items" className="no-underline">Pick what you bake fresh</a></Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </StepScreen>
  );
}

/* ---------- Items (setup step 3 and the Menu page) ---------- */

const itemsRule = UpdateSchema.shape.items.unwrap().min(1, "Pick at least one item to bake fresh.");

export function ItemsForm({ catalog, chosen, submitLabel, onSaved }: { catalog: CatalogItem[]; chosen: string[]; submitLabel: string; onSaved: () => void }) {
  const form = useForm({
    defaultValues: { items: chosen },
    onSubmit: async ({ value }) => {
      try {
        await api.updateShop({ items: value.items });
        toast.success("Saved. Tomorrow's sheet uses these items.");
        onSaved();
      } catch (e) {
        toast.error(`Couldn't save: ${(e as Error).message}`);
      }
    },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit(); }} className="flex flex-1 flex-col">
      <form.Field name="items" validators={{ onChange: itemsRule, onSubmit: itemsRule }}>
        {(field) => (
          <fieldset className="m-0 border-0 p-0">
            <legend className="sr-only">Items to bake fresh</legend>
            <Panel className="rounded-[22px] pt-1">
              {catalog.map((item) => {
                const checked = field.state.value.includes(item.id);
                return (
                  <label key={item.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-line px-3.5 first:border-t-0">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(on) => field.handleChange(on ? [...field.state.value, item.id] : field.state.value.filter((id) => id !== item.id))}
                      className="size-5 border-[rgba(241,230,212,0.4)] data-checked:border-ink data-checked:bg-ink"
                    />
                    <span className="flex-1 text-sm font-medium">{item.name}</span>
                    <span className="num text-[13px] text-ink-muted">{item.last7} {item.unit} / 7 days</span>
                  </label>
                );
              })}
            </Panel>
            {field.state.meta.errors.length > 0 && (
              <p role="alert" className="m-0 mt-2 text-sm text-up">{field.state.meta.errors.map((e) => (typeof e === "string" ? e : e?.message)).join(" ")}</p>
            )}
          </fieldset>
        )}
      </form.Field>
      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(submitting) => (
          <div className="mt-auto pt-6">
            <Button type="submit" size="lg" className="w-full md:w-auto" disabled={submitting}>{submitting ? "Saving…" : submitLabel}</Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}

export function SetupItems() {
  const { data, error, reload } = useData(api.shop);
  return (
    <StepScreen step={3} back="/setup/register/sandbox">
      <StepTitle title="Pick what you bake fresh" text="Proof forecasts these items every night. You can change this any time under Menu." />
      <div className="mt-[18px] flex flex-1 flex-col">
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!data && !error && <Panel><LoadingRows /></Panel>}
        {data && !data.config.register && (
          <p className="m-0 text-sm">Connect a register first. <a href="#/setup/register" className="font-semibold text-foreground">Connect one</a></p>
        )}
        {data?.config.register && <ItemsForm catalog={data.catalog} chosen={data.config.items} submitLabel="See tomorrow's sheet" onSaved={() => go("/")} />}
      </div>
    </StepScreen>
  );
}

/* ---------- Setup checklist (Shop tab) ---------- */

export function SetupChecklist() {
  const { data, error, reload } = useData(api.shop);
  const [resetting, setResetting] = useState(false);
  const c = data?.config;
  const steps = c
    ? [
        { done: !!c.type, title: "Your shop", note: `Union Square demo shop · ${c.type ? typeLabel(c.type) : "Type not set"} · Union Sq, Manhattan`, href: "/setup/type", action: c.type ? "Edit" : "Start" },
        { done: !!c.register, title: "Connect your register", note: c.register ? `Sandbox register · connected ${new Date(c.connectedAt!).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "About 2 minutes. Read-only, never touches prices or payments.", href: "/setup/register", action: c.register ? "Change" : "Connect" },
        { done: !!c.register && c.items.length > 0, title: "Pick what you bake fresh", note: c.register ? `${c.items.length} of ${data!.catalog.length} items` : "We'll pull your items from the register · 1 min", href: c.register ? "/setup/items" : "/setup/register", action: c.items.length ? "Edit" : "Pick" },
      ]
    : [];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);

  const reset = async () => {
    setResetting(true);
    try {
      await api.updateShop({ register: null });
      toast.success("Demo reset. The register is disconnected.");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-[1140px] flex-col gap-5 px-3.5 pt-4 md:px-10 md:pt-8">
      <h1 className="display m-0 text-[34px] leading-[1.05] tracking-[-0.02em] md:text-[46px]">
        {doneCount === 3 ? "Proof is baking" : "Let's get Proof baking"}
      </h1>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <div className="flex flex-wrap items-start gap-5">
        <section className="glass flex min-w-0 flex-[2_1_520px] flex-col gap-3 rounded-[28px] p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="display m-0 text-2xl font-normal">Three quick steps</h2>
            <div className="flex items-center gap-2.5 text-[13px] font-semibold">
              <span>{doneCount} of 3 done</span>
              <span aria-hidden className="block h-2 w-[140px] overflow-hidden rounded bg-surface-3">
                <motion.span className="block h-full rounded bg-awning" initial={false} animate={{ width: `${(doneCount / 3) * 100}%` }} transition={t.move()} />
              </span>
            </div>
          </div>
          {!data && !error && <LoadingRows rows={3} />}
          {steps.map((s, i) =>
            i === next ? (
              <div key={s.title} className="flex flex-col gap-3.5 rounded-[22px] border border-[rgba(224,165,38,0.3)] bg-[rgba(224,165,38,0.1)] p-4 md:p-5">
                <div className="flex items-center gap-3.5">
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-espresso">{i + 1}</span>
                  <div className="flex-1">
                    <div className="text-[17px] font-bold">{s.title}</div>
                    <div className="text-[13px] text-ink-muted">{s.note}</div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button asChild size="lg" className="h-12"><a href={`#${s.href}`} className="no-underline">{s.action}</a></Button>
                </div>
              </div>
            ) : (
              <div key={s.title} className={cn("flex min-h-16 items-center gap-3.5 rounded-[18px] px-4", s.done ? "bg-surface-2" : "border border-border bg-surface-1")}>
                {s.done ? (
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-awning text-white"><HugeiconsIcon icon={Tick02Icon} className="size-3.5" strokeWidth={3} /></span>
                ) : (
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[rgba(241,230,212,0.35)] text-[13px] font-bold">{i + 1}</span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{s.title}<span className="sr-only">{s.done ? " (done)" : ""}</span></div>
                  <div className="truncate text-[13px] text-ink-muted">{s.note}</div>
                </div>
                <a href={`#${s.href}`} className="flex min-h-11 items-center text-sm font-semibold text-foreground">{s.action}</a>
              </div>
            ),
          )}
          {data && (
            <div className="flex min-h-14 items-center gap-3.5 rounded-[18px] border border-dashed border-border px-4 text-ink-muted">
              <div className="flex-1">
                <div className="text-[15px] font-semibold">Choose shops to watch</div>
                <div className="text-[13px]">Competitors nearby, so we know when they close. Coming soon.</div>
              </div>
            </div>
          )}
        </section>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <section className="relative min-h-[220px] overflow-hidden rounded-[28px] bg-mustard p-[22px] text-[#1A100B]">
            <div aria-hidden className="absolute -right-10 -bottom-14 size-[200px] rounded-full bg-[#ECBC55]" />
            <ProofLogo size={56} title={null} colors={{ dough: "#F2C46D", pan: "#2A1A12" }} className="relative" />
            <h2 className="display relative m-0 mt-2 max-w-[220px] text-[26px] leading-[1.15] font-normal">
              {doneCount === 3 ? "Tomorrow's sheet is ready" : "Your first bake sheet arrives tonight"}
            </h2>
            <p className="relative m-0 mt-2 max-w-[200px] text-sm leading-[1.45]">
              {doneCount === 3 ? <a href="#/" className="font-semibold text-[#1A100B]">Open it</a> : "Finish setup and check back at 8 PM."}
            </p>
          </section>
          <section className="glass flex flex-col gap-3 rounded-3xl p-5">
            <h2 className="m-0 text-[15px] font-bold">Proof watches every night</h2>
            <div className="flex flex-wrap gap-2">
              {["Weather", "Street events", "Subway alerts", "School calendar"].map((x) => (
                <span key={x} className="rounded-full bg-surface-3 px-3 py-2 text-[13px] font-medium">{x}</span>
              ))}
            </div>
          </section>
          {c?.register && (
            <section className="glass flex flex-col gap-2 rounded-3xl p-5">
              <h2 className="m-0 text-[15px] font-bold">Running a demo?</h2>
              <p className="m-0 text-[13px] text-ink-muted">Disconnect the sandbox register to show setup from the start.</p>
              <Button variant="glass" className="self-start" onClick={reset} disabled={resetting}>{resetting ? "Resetting…" : "Reset demo"}</Button>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
