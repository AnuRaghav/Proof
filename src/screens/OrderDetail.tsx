// Track C owns this file. One order (#/orders/<id>): everything about it, its money actions, and the owner's
// messages to the buyer beside it. On a phone the messages sit behind a chat bubble.
// Live orders use Whop's chat; sandbox orders keep the owner's messages in Proof and send them to nobody.
// Nothing reaches a buyer unless the owner writes it or taps Refund / Bill the balance (CLAUDE.md).
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, BubbleChatIcon, Cancel01Icon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BuyerChat, CHAT_TOKEN_REFRESH_MS } from "@/components/BuyerChat";
import { ChatThread, usePoll } from "@/components/ChatThread";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, useData, type Business, type BuyerChats, type Order, type OrderAction, type OrderDetail as Detail, type OrderThread } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { foundWhere, money, whenNY } from "@/lib/format";
import { balanceLine, shortDay } from "@/lib/orders";
import { cn } from "@/lib/utils";
import { paidCents, PROMO_CHANNELS } from "../../netlify/lib/offers.mts";

export function OrderDetail({ orderId }: { orderId: string }) {
  const { businessId } = useBusiness();
  const detail = useData(useCallback(() => (businessId ? api.orderDetail(businessId, orderId) : new Promise<Detail>(() => {})), [businessId, orderId]));
  const business = useBusinessData(api.business);
  return (
    <Page title="Order" about={<a href="#/orders" className="inline-flex min-h-11 items-center gap-1"><HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" /> All orders</a>}>
      <Loaded state={business}>
        {(b) => <Loaded state={detail}>{(d) => <OrderBody detail={d} business={b} onChange={detail.reload} />}</Loaded>}
      </Loaded>
    </Page>
  );
}

function OrderBody({ detail, business, onChange }: { detail: Detail; business: Business; onChange: () => void }) {
  const { order: o, request } = detail;
  const [chatOpen, setChatOpen] = useState(false);
  const menu = new Map(business.menu.map((m) => [m.id, m]));

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-xl font-semibold">{whenNY(o.eventAt)}</h2>
              <Pill tone={o.status === "paid" ? "done" : "neutral"}>{o.status}</Pill>
              {o.dispute && <Pill tone="needs">disputed</Pill>}
              {o.sandbox && <SandboxTag />}
            </div>
            <p className="m-0 text-sm text-ink-muted">
              {o.fulfilment === "pickup" ? `Pickup in ${business.location.label}` : "Delivery"}
              {request?.wants.headcount ? ` · ${request.wants.headcount} people` : ""}
              {request?.wants.place ? ` · ${request.wants.place}` : ""}
            </p>
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 text-sm">
              {o.items.map((i) => {
                const item = menu.get(i.menuItemId);
                return (
                  <li key={i.menuItemId} className="flex items-baseline justify-between gap-3 py-2">
                    <span>
                      <span className="num">{i.quantity} ×</span> {item?.name ?? i.menuItemId}
                    </span>
                    {item && <span className="num text-ink-muted">{money(item.priceCents * i.quantity)}</span>}
                  </li>
                );
              })}
              <li className="flex items-baseline justify-between gap-3 py-2 font-semibold">
                <span>Total</span>
                <span className="num">{money(o.totalCents)}</span>
              </li>
            </ul>
          </Panel>

          <Payment order={o} onChange={onChange} />

          <Panel className="flex flex-col gap-2 p-4 text-sm">
            <h3 className="label m-0 font-normal">Where it came from</h3>
            <p className="m-0">
              Found {foundWhere[o.source]}
              {o.paidAt ? ` · paid ${shortDay(o.paidAt)}` : ""}
              {o.adId ? " · from one of your posts" : ""}
            </p>
            {request ? (
              <>
                <blockquote className="m-0 border-l-2 border-line pl-3 text-ink-muted">{request.text}</blockquote>
                {/^https?:\/\//.test(request.url) && !request.sandbox && (
                  <a href={request.url} target="_blank" rel="noreferrer" className="self-start">Open the original post</a>
                )}
              </>
            ) : (
              <p className="m-0 text-ink-muted">Ordered from your own order page.</p>
            )}
          </Panel>
        </div>

        {/* Desktop: the messages sit beside the order. */}
        <div className="hidden lg:sticky lg:top-5 lg:block">
          <Messages detail={detail} />
        </div>
      </div>

      {/* Phone and tablet: a chat bubble that opens the messages over the page. */}
      <button
        type="button"
        onClick={() => setChatOpen(true)}
        aria-label="Message the buyer"
        className="no-print fixed right-4 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-ink text-on-ink shadow-lg md:bottom-6 lg:hidden"
      >
        <HugeiconsIcon icon={BubbleChatIcon} className="size-6" />
      </button>
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Messages with the buyer"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed inset-0 z-40 flex flex-col bg-background p-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden"
          >
            <Messages detail={detail} fill onClose={() => setChatOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** What was paid, and the owner's two money actions: bill the balance and refund. */
function Payment({ order: o, onChange }: { order: Order; onChange: () => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState<OrderAction["action"] | null>(null);
  const left = paidCents(o) - (o.refundedCents ?? 0);
  const canBill = o.deposit && ["due", "past_due"].includes(o.deposit.balance.status);
  const balance = balanceLine(o);

  const act = async (action: OrderAction) => {
    setBusy(action.action);
    try {
      await api.orderAction(action);
      toast.success(action.action === "refund" ? "Refund sent through Whop" : "Balance billed through Whop");
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const refund = () => {
    if (!businessId) return;
    const typed = window.prompt(`Refund how much to the buyer's card? Up to ${money(left)}.`, (left / 100).toFixed(2));
    if (typed === null) return;
    const cents = Math.round(Number(typed.replace(/[$,\s]/g, "")) * 100);
    if (!Number.isFinite(cents) || cents <= 0 || cents > left) return void toast.error(`Enter an amount up to ${money(left)}.`);
    if (!window.confirm(`${o.sandbox ? "Sandbox: no money moves. " : ""}Whop refunds ${money(cents)} to the buyer's card and emails them. This can't be undone.`)) return;
    void act({ businessId, orderId: o.id, action: "refund", ...(cents < left && { amountCents: cents }) });
  };

  const bill = () => {
    if (!businessId || !o.deposit) return;
    const how = o.whopPaymentMethodId ? "Whop charges the card the buyer saved, the day before the event" : "Whop emails the buyer an invoice, due at the event";
    if (!window.confirm(`${o.sandbox ? "Sandbox: no money moves. " : ""}Bill the ${money(o.deposit.balance.cents)} balance? ${how}.`)) return;
    void act({ businessId, orderId: o.id, action: "bill_balance" });
  };

  return (
    <Panel className="flex flex-col gap-2 p-4 text-sm">
      <h3 className="label m-0 font-normal">Payment</h3>
      <p className="m-0">
        <span className="num">{money(paidCents(o))}</span> paid through Whop{o.deposit ? "" : ", in full"}
      </p>
      {balance && <p className={cn("m-0", o.deposit?.balance.status === "past_due" ? "text-up" : "text-ink-muted")}>{balance}</p>}
      {o.promo && (
        <p className="m-0 text-ink-muted">
          First-order code <code className="num">{o.promo.code}</code>, from {PROMO_CHANNELS[o.promo.channel].toLowerCase()}
        </p>
      )}
      {(o.refundedCents ?? 0) > 0 && <p className="m-0 text-ink-muted">Refunded <span className="num">{money(o.refundedCents!)}</span></p>}
      {o.dispute && (
        <p className="m-0 text-up">
          {o.dispute.inquiry ? "The buyer's bank is asking about" : "The buyer's bank opened a dispute on"} <span className="num">{money(o.dispute.amountCents)}</span>
          {o.dispute.reason ? ` (${o.dispute.reason})` : ""}: {o.dispute.status.replace(/_/g, " ")}. Answer it in your Whop dashboard
          {o.dispute.evidenceDueAt ? ` by ${shortDay(o.dispute.evidenceDueAt)}` : ""}.
        </p>
      )}
      {(canBill || (left > 0 && !o.dispute)) && (
        <div className="mt-1 flex flex-wrap gap-2">
          {canBill && <Button className="min-h-11" disabled={busy !== null} onClick={bill}>{busy === "bill_balance" ? "Billing…" : `Bill the ${money(o.deposit!.balance.cents)} balance`}</Button>}
          {left > 0 && !o.dispute && <Button variant="ghost" className="min-h-11" disabled={busy !== null} onClick={refund}>{busy === "refund" ? "Refunding…" : "Refund"}</Button>}
        </div>
      )}
    </Panel>
  );
}

/** The owner's messages to the buyer: Whop's chat for live orders, a sandbox thread for demo ones. */
function Messages({ detail, fill, onClose }: { detail: Detail; fill?: boolean; onClose?: () => void }) {
  const o = detail.order;
  return (
    <Panel as="div" className={cn("flex flex-col overflow-hidden p-0", fill ? "min-h-0 flex-1" : "h-[min(640px,calc(100dvh-120px))]")}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-3">
          <HugeiconsIcon icon={UserCircleIcon} className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold leading-tight">Buyer</span>
          <span className="truncate text-xs text-ink-muted">
            {shortDay(o.eventAt)} · {o.fulfilment} · <span className="num">{money(o.totalCents)}</span>
          </span>
        </div>
        {o.sandbox && <SandboxTag />}
        {onClose && (
          <button type="button" aria-label="Close messages" onClick={onClose} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent">
            <HugeiconsIcon icon={Cancel01Icon} className="size-5" />
          </button>
        )}
      </div>
      {o.sandbox ? <SandboxThread detail={detail} /> : <WhopThread order={o} />}
    </Panel>
  );
}

function WhopThread({ order }: { order: Order }) {
  const { businessId } = useBusiness();
  const chats = useBusinessData(api.buyerChats);
  const { reload } = chats;
  const [channelId, setChannelId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    const id = setInterval(reload, CHAT_TOKEN_REFRESH_MS);
    return () => clearInterval(id);
  }, [reload]);
  useEffect(() => {
    if (!businessId || !order.whopUserId) return;
    api.openBuyerChat(businessId, order.id).then((r) => setChannelId(r.channelId), (e: Error) => setError(e.message));
  }, [businessId, order.id, order.whopUserId]);

  const note = (text: string) => <p className="m-auto max-w-[32ch] p-6 text-center text-sm text-ink-muted">{text}</p>;
  if (!order.whopUserId) return note("Whop didn't say who paid for this order, so there's no chat with the buyer.");
  if (error) return note(`Couldn't open the chat. ${error}`);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        <Loaded state={chats}>
          {(c: BuyerChats) =>
            c.sandbox ? note("Whop isn't connected, so chats with buyers aren't available.") : channelId ? <BuyerChat token={c.token} accountId={c.accountId} channelId={channelId} height="100%" /> : note("Opening the chat…")
          }
        </Loaded>
      </div>
      {order.buyerPhone && <NudgeBuyer order={order} />}
    </div>
  );
}

/** The buyer asked for texts: after writing in Whop's chat, the owner can text them a link to it. */
function NudgeBuyer({ order }: { order: Order }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-sm">
      <span className="text-ink-muted">The buyer gets texts at {order.buyerPhone}.</span>
      <Button
        variant="glass"
        size="sm"
        disabled={busy || !businessId}
        onClick={async () => {
          setBusy(true);
          try {
            await api.messageBuyer({ businessId: businessId!, orderId: order.id, nudge: true });
            toast.success("Texted the buyer a link to this chat.");
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Texting…" : "Text them the chat link"}
      </Button>
    </div>
  );
}

/** Starting points for a first message, from the order itself. Tapping one fills the box; the owner edits and sends. */
function quickReplies(o: Order): string[] {
  const when = whenNY(o.eventAt);
  return [
    o.fulfilment === "pickup" ? `Thanks for your order! It'll be ready for pickup on ${when}.` : `Thanks for your order! We'll deliver on ${when}. What's the best address and contact on the day?`,
    "Any allergies or dietary needs we should know about?",
    "Just confirming: is the headcount still the same?",
  ];
}

/** Sandbox buyers aren't on Whop: the thread is kept in Proof, sent to nobody, and the demo buyer link shows the other side. */
function SandboxThread({ detail }: { detail: Detail }) {
  const { businessId } = useBusiness();
  const [thread, setThread] = useState<OrderThread | undefined>(detail.thread);
  const orderId = detail.order.id;
  // Picks up the buyer's replies (from the buyer link) while the page is open.
  usePoll(
    useCallback(() => {
      if (businessId) api.orderDetail(businessId, orderId).then((d) => d.thread && setThread(d.thread), () => {});
    }, [businessId, orderId]),
  );

  return (
    <ChatThread
      messages={thread?.messages ?? []}
      me="owner"
      them="Buyer"
      placeholder="Message the buyer"
      onSend={async (text) => {
        if (!businessId) return;
        const res = await api.messageBuyer({ businessId, orderId, text });
        if (res.thread) setThread(res.thread);
      }}
      note={
        <>
          Sandbox: kept here, not sent.{" "}
          {detail.buyerLink && (
            <a href={detail.buyerLink} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
              Open the buyer's side
            </a>
          )}
        </>
      }
      empty={(fill) => (
        <>
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-3">
            <HugeiconsIcon icon={BubbleChatIcon} className="size-6" />
          </span>
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Start the conversation</span>
            <span className="text-sm text-ink-muted">Tap a suggestion to edit it, or write your own.</span>
          </div>
          <div className="flex w-full flex-col gap-2 pt-1">
            {quickReplies(detail.order).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => fill(q)}
                className="min-h-11 rounded-[12px] border border-line px-3 py-2 text-left text-sm transition-colors hover:border-line-strong hover:bg-accent"
              >
                {q}
              </button>
            ))}
          </div>
        </>
      )}
    />
  );
}
