// What the owner sees while Autopilot runs: only what needs them, and the orders it has filled.
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, ArrowRight01Icon, CheckmarkCircle02Icon, SentIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Loaded, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Activity, type AutopilotView, type Business, type Order } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { ago, money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;

export function AutopilotFocus({ view, onChange }: { view: AutopilotView; onChange: () => void }) {
  const orders = useBusinessData(api.orders);
  const business = useBusinessData(api.business);
  const today = view.activity.filter((a) => Date.now() - Date.parse(a.at) < DAY);
  const tally = (k: Activity["kind"]) => today.filter((a) => a.kind === k).length;
  const parts = (
    [
      [tally("approved"), "reply approved", "replies approved"],
      [tally("confirmed"), "order confirmed", "orders confirmed"],
      [tally("answered"), "question answered", "questions answered"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => [n, n === 1 ? one : many] as const);

  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-[15px] text-ink-muted">
        {parts.length ? <>Last 24 hours: {parts.map(([n, label], i) => <span key={label as string}>{i > 0 && " · "}<span className="num text-foreground">{n}</span> {label}</span>)}.</> : "Autopilot is watching for new requests, payments and messages."}
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-lg font-semibold">
          Needs you {view.needsYou.length > 0 && <span className="num text-up">· {view.needsYou.length}</span>}
        </h2>
        <NeedsYou items={view.needsYou} onChange={onChange} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-lg font-semibold">Orders filled</h2>
        <Loaded state={orders}>
          {({ orders: list }) => <Loaded state={business}>{(b) => <Filled orders={list} business={b} confirmed={new Set(view.activity.filter((a) => a.kind === "confirmed").map((a) => a.id.replace("confirmed-", "")))} />}</Loaded>}
        </Loaded>
      </section>
    </div>
  );
}

const ACTION: Record<Activity["kind"], string> = { approved: "Copy and post", held: "Decide", handed_off: "Answer", confirmed: "Open", answered: "Open" };

function NeedsYou({ items, onChange }: { items: Activity[]; onChange: () => void }) {
  if (items.length === 0)
    return (
      <Panel className="flex items-center gap-2 p-5 text-[15px]">
        <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5 text-down" /> You're clear. Autopilot is handling the rest.
      </Panel>
    );
  return (
    <Panel as="div" className="divide-y divide-line">
      <AnimatePresence initial={false}>
        {items.map((a) => (
          <motion.div key={a.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
            <HugeiconsIcon icon={a.kind === "approved" ? SentIcon : Alert02Icon} className={cn("size-5 shrink-0", a.kind === "approved" ? "text-down" : "text-up")} />
            <div className="flex min-w-0 flex-1 basis-[60%] flex-col">
              <span className="text-[15px]">{a.text}</span>
              <span className="text-xs text-ink-muted">{ago(a.at)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {a.href && (
                <Button size="sm" asChild>
                  <a href={a.href}>{ACTION[a.kind]}</a>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await api.decideAutopilot({ businessId: a.businessId, action: "resolve", activityId: a.id });
                    onChange();
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                Dismiss
              </Button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </Panel>
  );
}

/** Paid orders coming up, and those done in the last week. */
function Filled({ orders, business, confirmed }: { orders: Order[]; business: Business; confirmed: Set<string> }) {
  const recent = orders
    .filter((o) => o.status !== "refunded" && (o.status !== "done" || Date.now() - Date.parse(o.eventAt) < 7 * DAY))
    .sort((a, b) => a.eventAt.localeCompare(b.eventAt));
  const name = (id: string) => business.menu.find((m) => m.id === id)?.name.replace(/\s*\(.*\)\s*$/, "") ?? id;
  if (recent.length === 0) return <Panel className="p-5 text-[15px] text-ink-muted">No orders yet. They show here as buyers pay.</Panel>;
  return (
    <Panel as="div" className="divide-y divide-line">
      {recent.map((o) => (
        <a key={o.id} href={`#/orders/${o.id}`} className="flex items-center gap-3 p-4 text-foreground no-underline hover:bg-accent">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {whenNY(o.eventAt)}
              {o.status === "done" ? <Pill tone="neutral">Done</Pill> : <Pill tone="done">Paid</Pill>}
              {confirmed.has(o.id) && <Pill tone="done">Confirmed</Pill>}
              {o.sandbox && <SandboxTag />}
            </span>
            <span className="truncate text-sm text-ink-muted">
              {o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")} · {o.fulfilment}
            </span>
          </div>
          <span className="num font-semibold">{money(o.totalCents)}</span>
          <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-ink-muted" />
        </a>
      ))}
    </Panel>
  );
}
