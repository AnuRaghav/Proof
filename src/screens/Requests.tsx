// Track B owns this file. Owner review: the post as it was found, what Proof understood, why it matched,
// and the drafted reply to approve, edit or decline. Nothing is sent without approval.
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Clock01Icon, Copy01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { PostShot } from "@/components/PostShot";
import { Loaded, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type Business, type Decision, type RequestForBusiness } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { money, whenNY } from "@/lib/format";
import { spring } from "@/lib/motion";
import { bySoonest, needsOwner, requestsChanged } from "@/lib/requests";
import { cn } from "@/lib/utils";

type Tab = "needs" | "approved" | "sent" | "closed";
const tabs: { id: Tab; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "approved", label: "Approved" },
  { id: "sent", label: "Sent" },
  { id: "closed", label: "Closed" },
];
/** Closed: declined by the owner, or expired before they decided. */
const tabOf = (r: RequestForBusiness): Tab => {
  const s = r.match.draft?.status;
  return s === "approved" ? "approved" : s === "sent" ? "sent" : needsOwner(r) ? "needs" : "closed";
};

/** People asking for catering, each with a drafted reply. A tab of the Inbox. */
export function RequestsTab() {
  const requests = useBusinessData(api.requests);
  const business = useBusinessData(api.business);
  const [tab, setTab] = useState<Tab>("needs");

  return (
    <div className="flex flex-col gap-4">
      <Loaded state={requests}>
        {({ requests: list }) => (
          <Loaded state={business}>
            {(b) => {
              const waiting = list.filter((r) => tabOf(r) === "needs");
              const drafted = waiting.reduce((sum, r) => sum + (r.match.draft?.totalCents ?? 0), 0);
              const shown = list.filter((r) => tabOf(r) === tab);
              if (tab === "needs") shown.sort(bySoonest);
              return (
                <>
                  <p className="m-0 max-w-[62ch] text-[15px] text-ink-muted">
                    {list.length === 0 ? (
                      "No requests yet. String searches public posts, forums and the web through the day."
                    ) : waiting.length === 0 ? (
                      "Nothing waiting. Proof keeps looking and will bring the next request here."
                    ) : (
                      <>
                        <strong className="font-semibold text-foreground">{waiting.length === 1 ? "1 request needs you" : `${waiting.length} requests need you`}</strong>
                        {drafted > 0 && <>, with <span className="num text-foreground">{money(drafted)}</span> in drafted orders</>}. Check each post, then approve the reply.
                      </>
                    )}
                  </p>

                  <div role="group" aria-label="Filter requests" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-surface-1 p-1">
                    {tabs.map((t) => {
                      const count = list.filter((r) => tabOf(r) === t.id).length;
                      const active = tab === t.id;
                      return (
                        <button
                          key={t.id}
                          aria-pressed={active}
                          onClick={() => setTab(t.id)}
                          className={cn("relative flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm transition-colors", active ? "font-semibold text-on-ink" : "text-ink-muted hover:text-foreground")}
                        >
                          {active && <motion.span layoutId="req-tab" transition={spring.snappy} className="absolute inset-0 rounded-full bg-ink" />}
                          <span className="relative">{t.label}</span>
                          <span className={cn("num relative text-xs", active ? "opacity-70" : "opacity-60")}>{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence mode="popLayout" initial={false}>
                    {shown.length === 0 ? (
                      <motion.div key={`empty-${tab}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <Panel className="flex flex-col items-start gap-1 p-6">
                          <p className="m-0 font-semibold">{tab === "needs" ? "You're all caught up" : tab === "closed" ? "Nothing closed yet" : `Nothing ${tabs.find((t) => t.id === tab)!.label.toLowerCase()} yet`}</p>
                          <p className="m-0 text-sm text-ink-muted">{tab === "needs" ? "New requests show up here as soon as Proof matches them to the shop." : "Requests move here as you act on them."}</p>
                        </Panel>
                      </motion.div>
                    ) : (
                      shown.map((r) => (
                        <motion.div key={r.request.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={spring.gentle}>
                          <RequestCard item={r} business={b} onChange={requests.reload} />
                        </motion.div>
                      ))
                    )}
                  </AnimatePresence>
                </>
              );
            }}
          </Loaded>
        )}
      </Loaded>
    </div>
  );
}

function RequestCard({ item: { request, match }, business, onChange }: { item: RequestForBusiness; business: Business; onChange: () => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const draft = match.draft;
  const expired = request.status === "expired" && draft?.status === "drafted";
  const [text, setText] = useState(draft?.message ?? "");
  const menu = (id: string) => business.menu.find((m) => m.id === id);
  const storyLeft = request.source === "social_story" ? 24 - (Date.now() - Date.parse(request.postedAt)) / 3_600_000 : null;
  const w = request.wants;
  const details = [w.food, w.headcount && `${w.headcount} people`, w.eventAt && whenNY(w.eventAt), w.place, ...w.diets].filter(Boolean).join(" · ");

  const decide = async (action: Decision["action"], message?: string) => {
    if (!businessId) return;
    setBusy(true);
    try {
      await api.decide({ requestId: request.id, businessId, action, message });
      if (action === "approve") toast.success("Approved. Copy the reply and post it.");
      if (action === "decline") toast("Declined. Nothing was sent.");
      if (action === "sent") toast.success("Marked as sent.");
      setEditing(false);
      onChange();
      requestsChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel as="div" className={cn("grid gap-5 p-4 md:gap-7 md:p-6", request.screenshotUrl && "md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]")}>
      <PostShot post={request} onCaptured={onChange} />

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-lg font-semibold [text-wrap:balance]">{details ? details[0].toUpperCase() + details.slice(1) : "Catering request"}</h2>
            {request.sandbox && <SandboxTag />}
          </div>
          {storyLeft !== null && storyLeft > 0 && (
            <p className="m-0 flex items-center gap-1.5 text-sm text-up">
              <HugeiconsIcon icon={Clock01Icon} className="size-4" /> Story disappears in {Math.max(1, Math.floor(storyLeft))} h
            </p>
          )}
          <p className="m-0 flex items-center gap-1.5 text-sm text-ink-muted">
            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4 shrink-0 text-down" />
            <span><span className="text-down">Matched:</span> {match.reasons.join(", ")}</span>
          </p>
          {match.warnings?.map((r) => (
            <p key={r} className="m-0 flex items-center gap-1.5 text-sm text-up">
              <HugeiconsIcon icon={Alert02Icon} className="size-4" /> {r[0].toUpperCase() + r.slice(1)}
            </p>
          ))}
        </div>

        {draft && business.sandbox && !request.sandbox && (
          <p className="m-0 flex items-start gap-1.5 rounded-[12px] border border-line bg-surface-1 p-3 text-sm">
            <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0 text-up" />
            <span>
              <strong className="font-semibold">A real post, and a real person.</strong> {business.name}'s catering menu and prices are sandbox placeholders, so
              check the order and price before you post this reply.
            </span>
          </p>
        )}

        {draft && (
          <section aria-label="Your reply" className="flex flex-col gap-3 rounded-[16px] border border-line bg-surface-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Reply from {business.name}</span>
              {expired ? (
                <Pill tone="neutral">Expired</Pill>
              ) : (
                <Pill tone={draft.status === "drafted" ? "needs" : draft.status === "declined" ? "neutral" : "done"}>
                  {draft.status === "drafted" ? "Draft" : draft.status[0].toUpperCase() + draft.status.slice(1)}
                </Pill>
              )}
            </div>
            {editing ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                aria-label="Edit the reply"
                className="w-full resize-y rounded-[12px] border border-input bg-background p-3 text-[15px] leading-[1.5] text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            ) : (
              <p className="m-0 max-w-[65ch] rounded-[14px] rounded-tl-[4px] bg-ink px-3.5 py-3 text-[15px] leading-[1.5] text-on-ink">{draft.message}</p>
            )}
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 text-sm">
              {draft.items.map((i) => {
                const m = menu(i.menuItemId);
                return (
                  <li key={i.menuItemId} className="flex items-baseline justify-between gap-3 py-2">
                    <span>
                      <span className="num text-ink-muted">{i.quantity} ×</span> {m?.name ?? i.menuItemId}
                    </span>
                    <span className="num">{m ? money(m.priceCents * i.quantity) : ""}</span>
                  </li>
                );
              })}
              <li className="flex items-baseline justify-between gap-3 pt-2.5 font-semibold">
                <span>Order total</span>
                <span className="num text-lg">{money(draft.totalCents)}</span>
              </li>
            </ul>
          </section>
        )}

        {expired && (
          <p className="m-0 flex items-center gap-2 text-sm text-ink-muted">
            <HugeiconsIcon icon={Clock01Icon} className="size-4" /> Expired: {request.source === "social_story" ? "the story is gone" : "the event has passed"}. Nothing was sent.
          </p>
        )}

        {draft?.status === "drafted" && !expired && (
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <Button size="lg" disabled={busy || !text.trim()} onClick={() => decide("edit", text.trim())}>Save reply</Button>
                <Button variant="ghost" disabled={busy} onClick={() => { setEditing(false); setText(draft.message); }}>Cancel</Button>
              </>
            ) : (
              <>
                <Button size="lg" disabled={busy} onClick={() => decide("approve")}>
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5" /> Approve reply
                </Button>
                <Button variant="glass" disabled={busy} onClick={() => setEditing(true)}>
                  <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" /> Edit
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => decide("decline")}>Decline</Button>
              </>
            )}
          </div>
        )}

        {draft?.status === "approved" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              onClick={() => {
                navigator.clipboard?.writeText(`${draft.message} ${draft.paymentUrl ? new URL(draft.paymentUrl, location.origin).href : ""}`.trim());
                toast.success("Reply copied. Paste it on the post.");
                window.open(request.url, "_blank", "noopener");
              }}
            >
              <HugeiconsIcon icon={Copy01Icon} className="size-5" /> Copy reply and open post
            </Button>
            <Button variant="glass" disabled={busy} onClick={() => decide("sent")}>I posted it</Button>
          </div>
        )}

        {draft?.status === "sent" && (
          <p className="m-0 flex items-center gap-2 text-sm text-ink-muted">
            <HugeiconsIcon icon={Clock01Icon} className="size-4" /> Reply sent. Waiting for the buyer to order through the link.
          </p>
        )}
      </div>
    </Panel>
  );
}
