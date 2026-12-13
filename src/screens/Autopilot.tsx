// Autopilot: one switch that runs the catering lifecycle on the owner's standing approval, within their limits,
// and a live view of it: where every job is, what Autopilot just did, and what needs the owner.
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { Alert02Icon, BubbleChatIcon, CheckmarkCircle02Icon, InboxIcon, RefreshIcon, Rocket01Icon, SentIcon, ShoppingBag01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loaded, Page, Panel, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api, type Activity, type AutopilotSettings, type AutopilotView, type Business } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, money } from "@/lib/format";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** How often the view refreshes while it's open. */
const POLL_MS = 10_000;

export function Autopilot() {
  const view = useBusinessData(api.autopilot);
  const business = useBusinessData(api.business);
  const { reload } = view;
  useEffect(() => {
    const id = setInterval(reload, POLL_MS);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <Page title="Autopilot">
      <Loaded state={view}>
        {(v) => <Loaded state={business}>{(b) => <AutopilotBody view={v} business={b} onChange={reload} />}</Loaded>}
      </Loaded>
    </Page>
  );
}

function AutopilotBody({ view, business, onChange }: { view: AutopilotView; business: Business; onChange: () => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState<"toggle" | "run" | "save" | null>(null);
  const s = view.settings;

  const send = async (kind: "toggle" | "run" | "save", settings?: AutopilotSettings) => {
    if (!businessId) return;
    setBusy(kind);
    try {
      const { onSince: _, ...rest } = settings ?? s;
      await api.decideAutopilot(kind === "run" ? { businessId, action: "run" } : { businessId, action: "settings", settings: rest });
      if (kind === "toggle") toast.success(settings?.on ? "Autopilot is on. It's working through what's waiting." : "Autopilot is paused. Everything waits for you.");
      if (kind === "save") toast.success("Limits saved.");
      if (kind === "run") toast("Autopilot did a pass.");
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Panel className={cn("flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between", s.on && "border-down/40")}>
        <div className="flex items-start gap-3">
          <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", s.on ? "bg-down shadow-[0_0_0_4px_var(--down-bg)]" : "bg-neutral-bg ring-1 ring-line")} aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="m-0 text-lg font-semibold">{s.on ? "Autopilot is running" : "Autopilot is off"}</p>
            <p className="m-0 max-w-[58ch] text-sm text-ink-muted">
              {s.on
                ? `It approves replies up to ${money(s.maxOrderCents)} that fit your menu and notice, confirms paid orders and answers routine buyer questions. Anything else comes to you.${view.lastRun ? ` Last pass ${ago(view.lastRun)}.` : ""}`
                : "Turn it on and Proof works the whole order on its own, within your limits below. Anything outside them waits for you, with an alert."}
            </p>
            {business.sandbox && <div><SandboxTag /></div>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {s.on && (
            <Button variant="glass" disabled={busy !== null} onClick={() => send("run")}>
              <HugeiconsIcon icon={RefreshIcon} className={cn("size-4", busy === "run" && "animate-spin")} /> Run now
            </Button>
          )}
          <Button size="lg" variant={s.on ? "glass" : "default"} disabled={busy !== null} onClick={() => send("toggle", { ...s, on: !s.on })}>
            <HugeiconsIcon icon={Rocket01Icon} className="size-5" /> {busy === "toggle" ? "…" : s.on ? "Pause Autopilot" : "Turn on Autopilot"}
          </Button>
        </div>
      </Panel>

      <Lifecycle view={view} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">Needs you · {view.needsYou.length}</h2>
          <NeedsYou items={view.needsYou} businessId={business.id} onChange={onChange} />
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="label m-0 font-normal">What Autopilot did</h2>
          <Feed items={view.activity} />
        </section>
      </div>

      <Limits settings={s} saving={busy === "save"} onSave={(next) => send("save", next)} />
    </>
  );
}

const STAGES: { key: keyof AutopilotView["lifecycle"]; label: string; hint: string; icon: IconSvgElement; owner?: boolean }[] = [
  { key: "found", label: "Found", hint: "people asking, 30 days", icon: InboxIcon },
  { key: "waiting", label: "Waiting on you", hint: "replies to decide", icon: Alert02Icon, owner: true },
  { key: "readyToPost", label: "Ready to post", hint: "approved, paste them", icon: SentIcon, owner: true },
  { key: "replied", label: "Replied", hint: "posted, 30 days", icon: BubbleChatIcon },
  { key: "paid", label: "Paid", hint: "upcoming orders", icon: ShoppingBag01Icon },
  { key: "confirmed", label: "Confirmed", hint: "buyer told by Autopilot", icon: CheckmarkCircle02Icon },
  { key: "done", label: "Done", hint: "fed, 30 days", icon: CheckmarkCircle02Icon },
];

function Lifecycle({ view }: { view: AutopilotView }) {
  return (
    <section aria-label="Where every order is" className="flex flex-col gap-2">
      <h2 className="label m-0 font-normal">The lifecycle, live</h2>
      <ol className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4 lg:grid-cols-7">
        {STAGES.map((st, i) => {
          const n = view.lifecycle[st.key];
          const attention = st.owner && n > 0;
          return (
            <li key={st.key} className={cn("relative flex flex-col gap-1 rounded-[14px] border p-3", attention ? "border-up/50 bg-up-bg" : "border-line bg-surface-1")}>
              <span className={cn("flex items-center gap-1.5 text-xs", attention ? "text-up" : "text-ink-muted")}>
                <HugeiconsIcon icon={st.icon} className="size-3.5" /> {st.label}
              </span>
              <motion.span key={n} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={spring.snappy} className="num text-[28px] leading-none">
                {n}
              </motion.span>
              <span className="text-[11.5px] text-ink-muted">{st.hint}</span>
              {i < STAGES.length - 1 && <span aria-hidden className="absolute top-1/2 -right-2 hidden h-px w-2 bg-line lg:block" />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function NeedsYou({ items, businessId, onChange }: { items: Activity[]; businessId: string; onChange: () => void }) {
  if (items.length === 0)
    return (
      <Panel className="flex items-center gap-2 p-4 text-sm text-ink-muted">
        <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 text-down" /> Nothing needs you right now.
      </Panel>
    );
  return (
    <Panel as="div" className="divide-y divide-line">
      <AnimatePresence initial={false}>
        {items.map((a) => (
          <motion.div key={a.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-2 p-4 text-sm">
            <p className="m-0 flex items-start gap-2">
              <HugeiconsIcon icon={a.kind === "approved" ? SentIcon : Alert02Icon} className={cn("mt-0.5 size-4 shrink-0", a.kind === "approved" ? "text-down" : "text-up")} />
              <span>{a.text}</span>
            </p>
            <div className="flex items-center gap-2 pl-6">
              {a.href && (
                <Button size="sm" variant="glass" asChild>
                  <a href={a.href}>{a.kind === "approved" ? "Copy and post" : a.kind === "handed_off" ? "Answer them" : "Decide"}</a>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await api.decideAutopilot({ businessId, action: "resolve", activityId: a.id });
                    onChange();
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                Dismiss
              </Button>
              <span className="ml-auto text-xs text-ink-muted">{ago(a.at)}</span>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </Panel>
  );
}

const KIND: Record<Activity["kind"], { icon: IconSvgElement; tone: string }> = {
  approved: { icon: CheckmarkCircle02Icon, tone: "text-down" },
  confirmed: { icon: ShoppingBag01Icon, tone: "text-down" },
  answered: { icon: BubbleChatIcon, tone: "text-down" },
  held: { icon: Alert02Icon, tone: "text-up" },
  handed_off: { icon: Alert02Icon, tone: "text-up" },
};

function Feed({ items }: { items: Activity[] }) {
  if (items.length === 0) return <Panel className="p-4 text-sm text-ink-muted">Nothing yet. Turn Autopilot on and its work shows here as it happens.</Panel>;
  return (
    <Panel as="div" className="p-0">
      <ol className="m-0 flex list-none flex-col p-0">
      <AnimatePresence initial={false}>
        {items.map((a) => (
          <motion.li key={a.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2.5 border-b border-line px-4 py-3 text-sm last:border-b-0">
            <HugeiconsIcon icon={KIND[a.kind].icon} className={cn("mt-0.5 size-4 shrink-0", KIND[a.kind].tone)} />
            <span className="flex-1">{a.href ? <a href={a.href} className="text-foreground no-underline hover:underline">{a.text}</a> : a.text}</span>
            <span className="shrink-0 text-xs text-ink-muted">{ago(a.at)}</span>
          </motion.li>
        ))}
      </AnimatePresence>
      </ol>
    </Panel>
  );
}

function Limits({ settings, saving, onSave }: { settings: AutopilotSettings; saving: boolean; onSave: (s: AutopilotSettings) => void }) {
  const [max, setMax] = useState(String(settings.maxOrderCents / 100));
  const [jobs, setJobs] = useState({ approveReplies: settings.approveReplies, confirmOrders: settings.confirmOrders, answerQuestions: settings.answerQuestions });
  useEffect(() => {
    setMax(String(settings.maxOrderCents / 100));
    setJobs({ approveReplies: settings.approveReplies, confirmOrders: settings.confirmOrders, answerQuestions: settings.answerQuestions });
  }, [settings.maxOrderCents, settings.approveReplies, settings.confirmOrders, settings.answerQuestions]);
  const cents = Math.round(Number(max) * 100);
  const valid = Number.isFinite(cents) && cents >= 0;
  const changed = cents !== settings.maxOrderCents || (Object.keys(jobs) as (keyof typeof jobs)[]).some((k) => jobs[k] !== settings[k]);
  const JOBS: { key: keyof typeof jobs; label: string; hint: string }[] = [
    { key: "approveReplies", label: "Approve replies", hint: "Replies on your menu, with enough notice, no diet warnings and not on a blocked date. You still paste them where the person asked." },
    { key: "confirmOrders", label: "Confirm paid orders", hint: "A message in the buyer's chat with what's coming and when." },
    { key: "answerQuestions", label: "Answer routine questions", hint: "Pickup time, place, what's in the order, what's paid. Changes, cancellations and allergies always come to you." },
  ];
  return (
    <Panel className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-base font-semibold">Your limits</h2>
        <p className="m-0 max-w-[58ch] text-sm text-ink-muted">Autopilot only does these jobs, and only for orders up to your limit. Turning it on is your approval for them.</p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Approve orders up to</span>
        <span className="flex max-w-[220px] items-center rounded-[10px] border border-line bg-background px-3">
          <span className="text-ink-muted">$</span>
          <input value={max} inputMode="numeric" onChange={(e) => setMax(e.target.value.replace(/[^\d.]/g, ""))} aria-invalid={!valid} className="min-h-11 w-full bg-transparent px-1.5 outline-none" />
        </span>
        <span className="text-xs text-ink-muted">Bigger orders always wait for you.</span>
      </label>
      <div className="flex flex-col gap-3">
        {JOBS.map((j) => (
          <label key={j.key} className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox checked={jobs[j.key]} onCheckedChange={(c) => setJobs({ ...jobs, [j.key]: c === true })} className="mt-0.5" />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{j.label}</span>
              <span className="text-ink-muted">{j.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div>
        <Button disabled={!valid || !changed || saving} onClick={() => onSave({ ...settings, ...jobs, maxOrderCents: cents })}>
          {saving ? "Saving…" : "Save limits"}
        </Button>
      </div>
    </Panel>
  );
}
