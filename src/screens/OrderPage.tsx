// Track C owns this file. The public order page a buyer opens from the reply link (#/o/<draftId>).
// Phone first, no account: check the suggested order, adjust it, pick pickup or delivery, pay.
import { HugeiconsIcon } from "@hugeicons/react";
import { BubbleChatIcon, Store01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import { BuyerChat } from "@/components/BuyerChat";
import { ChatThread, usePoll } from "@/components/ChatThread";
import { ProofLogo } from "@/components/ProofLogo";
import { ErrorNote, Loaded, Panel, SandboxTag } from "@/components/parts";
import { WhopBadge, WhopTrust } from "@/components/WhopTrust";
import { Button } from "@/components/ui/button";
import { api, useData, type BuyerChatView, type CheckoutView, type Order, type Session } from "@/lib/api";
import { signInUrl } from "@/screens/MyOrders";
import { money, whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";
import { depositFor } from "../../netlify/lib/offers.mts";

/** The buyer's private chat key: in the link Whop sends them back to after paying (?k=…), or set after a sandbox payment. */
const keyInHash = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("k") ?? undefined;

export function OrderPage({ draftId }: { draftId: string }) {
  const view = useData(useCallback(() => api.checkout(draftId), [draftId]));
  const [chatKey, setChatKey] = useState(keyInHash);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-3.5 py-6">
      {view.error ? (
        <div className="flex flex-col gap-3 pt-10">
          <h1 className="display m-0 text-[28px] font-normal">This order link isn't active</h1>
          <p className="m-0 text-sm text-ink-muted">Ask the business that replied to you for a new link.</p>
          {!view.error.includes("isn't active") && <ErrorNote message={view.error} onRetry={view.reload} />}
        </div>
      ) : (
        <Loaded state={view}>{(v) =>
            v.paid ? (
              <Paid view={v} chatKey={chatKey} />
            ) : (
              <OrderForm
                view={v}
                onPaid={(key) => {
                  // Keep the key in the address, so this page (and a bookmark of it) still opens the chat later.
                  if (key) {
                    window.history.replaceState(null, "", `#/o/${encodeURIComponent(draftId)}?k=${encodeURIComponent(key)}`);
                    setChatKey(key);
                  }
                  view.reload();
                }}
              />
            )
          }</Loaded>
      )}
      <BuyerAccount />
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
      <WhopBadge sandbox={view.sandbox} className="w-fit" />
      <p className="m-0 text-sm text-ink-muted">
        {request.eventAt ? `Catering for your event on ${whenNY(request.eventAt)}` : "Catering for your event"}
        {request.headcount ? ` · ${request.headcount} people` : ""}
      </p>
    </div>
  );
}

function OrderForm({ view, onPaid }: { view: CheckoutView; onPaid: (buyerKey?: string) => void }) {
  const { business } = view;
  // Start from the suggested order; the rest of the menu can be added at 0.
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(view.draft.items.map((i) => [i.menuItemId, i.quantity])));
  const [fulfilment, setFulfilment] = useState<Order["fulfilment"]>("pickup");
  const [showAll, setShowAll] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string>();
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => setError(undefined), [qty, fulfilment, code, phone]);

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
      const res = await api.startCheckout({ draftId: view.draftId, items, fulfilment, sandboxPay: view.sandbox, ...(view.sandbox && code.trim() && { promoCode: code.trim() }), ...(phone.trim() && { buyerPhone: phone.trim() }) });
      if (res.url) window.location.href = res.url;
      else onPaid(res.buyerKey);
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
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Text me about this order (optional)</span>
        <input
          className="min-h-11 rounded-[10px] border border-line bg-transparent px-3"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Your mobile number"
        />
        <span className="text-xs text-ink-muted">
          {business.name} texts you the confirmation and a link when they message you. Order updates only; reply STOP to stop.
        </span>
      </label>
      {underMin && <p className="m-0 text-sm text-up">The minimum order is {money(business.minOrderCents)}.</p>}
      {error && <p role="alert" className="m-0 text-sm text-up">Payment didn't go through. {error}</p>}

      {view.canPay !== false && <WhopTrust shop={business.name} sandbox={view.sandbox} />}
      {view.canPay === false ? (
        <p className="m-0 text-sm text-ink-muted">{business.name} can't take payment online yet. Reply to their message to order.</p>
      ) : (
        <Button size="lg" className="w-full" disabled={paying || underMin || total === 0} onClick={pay}>
          {paying ? "Paying…" : `Pay ${money(deposit?.cents ?? total)}${deposit ? " deposit" : ""}${view.sandbox ? " with Whop (demo)" : " with Whop"}`}
        </Button>
      )}
    </>
  );
}

function Paid({ view, chatKey }: { view: CheckoutView; chatKey?: string }) {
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
      {chatKey ? (
        <BuyerMessages draftId={view.draftId} chatKey={chatKey} businessName={view.business.name} sandbox={view.sandbox} />
      ) : (
        <p className="m-0 px-1 text-sm text-ink-muted">
          To message {view.business.name} about this order, open the link you were sent back to after paying.
        </p>
      )}
    </>
  );
}

/** The chat with the business about this paid order. Only for the buyer: it needs the private key from their link. */
function BuyerMessages({ draftId, chatKey, businessName, sandbox }: { draftId: string; chatKey: string; businessName: string; sandbox: boolean }) {
  const chat = useData(useCallback(() => api.buyerChat(draftId, chatKey), [draftId, chatKey]));
  const [live, setLive] = useState<BuyerChatView>();
  const { data } = chat;
  useEffect(() => setLive(data), [data]);
  // The business's replies show up while the page is open (sandbox; Whop's element updates itself).
  usePoll(
    useCallback(() => {
      if (sandbox) api.buyerChat(draftId, chatKey).then(setLive, () => {});
    }, [sandbox, draftId, chatKey]),
  );

  return (
    <Panel as="section" aria-label={`Messages with ${businessName}`} className="flex h-[min(520px,75dvh)] flex-col overflow-hidden p-0">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-3">
          <HugeiconsIcon icon={Store01Icon} className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold leading-tight">{businessName}</span>
          <span className="text-xs text-ink-muted">Questions about your order? Message them here.</span>
        </div>
        {sandbox && <SandboxTag />}
      </div>
      {chat.error ? (
        <p className="m-auto max-w-[32ch] p-6 text-center text-sm text-ink-muted">This chat link isn't active. Reply to {businessName} where you found them.</p>
      ) : !live ? (
        <p className="m-auto p-6 text-sm text-ink-muted">Opening the chat…</p>
      ) : "messages" in live ? (
        <ChatThread
          messages={live.messages}
          me="buyer"
          them={businessName}
          placeholder={`Message ${businessName}`}
          onSend={async (text) => setLive(await api.buyerReply({ draftId, k: chatKey, text }))}
          note="Sandbox: kept in Proof, the business sees it on their order page."
          empty={() => (
            <>
              <span className="flex size-12 items-center justify-center rounded-full bg-surface-3">
                <HugeiconsIcon icon={BubbleChatIcon} className="size-6" />
              </span>
              <div className="flex flex-col gap-1">
                <span className="font-semibold">No messages yet</span>
                <span className="max-w-[32ch] text-sm text-ink-muted">Ask about pickup, allergies or changes. Messages from {businessName} show up here.</span>
              </div>
            </>
          )}
        />
      ) : "unavailable" in live ? (
        <p className="m-auto max-w-[32ch] p-6 text-center text-sm text-ink-muted">{live.unavailable}</p>
      ) : (
        <div className="min-h-0 flex-1">
          <BuyerChat token={live.token} accountId={live.accountId} channelId={live.channelId} height="100%" />
        </div>
      )}
    </Panel>
  );
}

/** Sign in with Whop so this order (and the next) shows under "Your orders". Hidden while sign-in is off. */
function BuyerAccount() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => void api.session().then(setSession, () => setSession({ enabled: false })), []);
  if (!session?.enabled) return null;
  return (
    <p className="m-0 mt-2 text-center text-sm text-ink-muted">
      {session.user ? (
        <a href="#/me">See all your orders</a>
      ) : (
        <>
          <a href={signInUrl()}>Sign in with Whop</a> to keep your orders and chats in one place.
        </>
      )}
    </p>
  );
}
