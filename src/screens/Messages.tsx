// Track C owns this file. Chats with buyers, inside the app: Whop's own chat element over the business's
// Whop support chats. The owner writes every message; Proof sends nothing by itself (CLAUDE.md).
import { HugeiconsIcon } from "@hugeicons/react";
import { BubbleChatIcon } from "@hugeicons/core-free-icons";
import { loadWhop } from "@whop/elements";
import { Chat, ChatElement, WhopElements } from "@whop/elements-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { TabIntro } from "@/components/TabIntro";
import { Loaded, Panel, SandboxTag } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type Business, type BuyerChats, type Order } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, money, whenNY } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Load Whop's hosted elements once per page, the first time Messages opens.
let whop: ReturnType<typeof loadWhop> | undefined;
const elements = () => (whop ??= loadWhop());

/** Whop's tokens last about an hour; fetch a fresh one before then. */
const REFRESH_MS = 45 * 60_000;

export function MessagesTab() {
  const chats = useBusinessData(api.buyerChats);
  const orders = useBusinessData(api.orders);
  const business = useBusinessData(api.business);
  const { reload } = chats;
  useEffect(() => {
    const id = setInterval(reload, REFRESH_MS);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <div className="flex flex-col gap-4">
      <TabIntro text="Buyers who order pay through Whop, and you talk to them here in your Whop chat. Only you write these messages; Proof never messages a buyer by itself." />
      <Loaded state={chats}>
        {(c) => (
          <Loaded state={orders}>
            {({ orders: list }) => (
              <Loaded state={business}>{(b) => <MessagesBody chats={c} orders={list} business={b} onChange={reload} />}</Loaded>
            )}
          </Loaded>
        )}
      </Loaded>
    </div>
  );
}

function MessagesBody({ chats, orders, business, onChange }: { chats: BuyerChats; orders: Order[]; business: Business; onChange: () => void }) {
  const { businessId } = useBusiness();
  const { theme } = useTheme();
  const [channelId, setChannelId] = useState<string | null>(chats.sandbox ? null : (chats.chats[0]?.channelId ?? null));
  const [opening, setOpening] = useState<string | null>(null);
  const name = (id: string) => business.menu.find((m) => m.id === id)?.name ?? id;
  const orderLine = (o: Order) => `${whenNY(o.eventAt)} · ${o.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")} · ${money(o.totalCents)}`;

  if (chats.sandbox) {
    return (
      <Panel className="flex flex-col items-start gap-2 p-6">
        <p className="m-0 flex items-center gap-2 font-semibold">
          <HugeiconsIcon icon={BubbleChatIcon} className="size-5" /> Whop isn't connected
        </p>
        <p className="m-0 max-w-[60ch] text-sm text-ink-muted">
          Chats with buyers run through Whop. Once Whop is connected, every buyer who pays gets a chat here, and you answer them without leaving Proof.
        </p>
        {business.sandbox && <SandboxTag />}
      </Panel>
    );
  }

  const byBuyer = new Map(orders.filter((o) => o.whopUserId).map((o) => [o.whopUserId!, o]));
  const chatted = new Set(chats.chats.map((c) => c.customerUserId));
  const waiting = orders.filter((o) => o.whopUserId && !chatted.has(o.whopUserId) && o.status !== "refunded");

  const open = async (order: Order) => {
    if (!businessId) return;
    setOpening(order.id);
    try {
      const { channelId: id } = await api.openBuyerChat(businessId, order.id);
      setChannelId(id);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOpening(null);
    }
  };

  if (chats.chats.length === 0 && waiting.length === 0)
    return (
      <Panel className="flex flex-col items-start gap-1 p-6">
        <p className="m-0 flex items-center gap-2 font-semibold">
          <HugeiconsIcon icon={BubbleChatIcon} className="size-5" /> No buyer chats yet
        </p>
        <p className="m-0 max-w-[60ch] text-sm text-ink-muted">When someone pays through Whop, they show up here and you can message them in your Whop chat without leaving Proof.</p>
      </Panel>
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Panel as="div" className="flex flex-col p-1.5">
        {chats.chats.map((c) => {
          const order = c.customerUserId ? byBuyer.get(c.customerUserId) : undefined;
          const active = c.channelId === channelId;
          return (
            <button
              key={c.channelId}
              type="button"
              aria-pressed={active}
              onClick={() => setChannelId(c.channelId)}
              className={cn("flex min-h-14 flex-col items-start gap-0.5 rounded-[10px] px-3 py-2 text-left text-sm", active ? "bg-ink text-on-ink" : "hover:bg-accent")}
            >
              <span className="flex w-full items-center justify-between gap-2 font-semibold">
                {order ? "Buyer" : "Whop customer"}
                {c.awaitingReply && <span className={cn("text-xs font-normal", active ? "opacity-80" : "text-up")}>Needs a reply</span>}
              </span>
              <span className={cn("line-clamp-2 text-xs", active ? "opacity-80" : "text-ink-muted")}>
                {order ? orderLine(order) : c.lastMessageAt ? `Last message ${ago(c.lastMessageAt)}` : "No messages yet"}
              </span>
            </button>
          );
        })}
        {waiting.length > 0 && (
          <div className="mt-1 flex flex-col gap-1 border-t border-line p-2">
            <span className="label text-[10px]">Paid, no chat yet</span>
            {waiting.map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="line-clamp-2 text-ink-muted">{orderLine(o)}</span>
                <Button size="sm" variant="glass" disabled={opening === o.id} onClick={() => open(o)}>
                  {opening === o.id ? "Opening…" : "Message"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel as="div" className="overflow-hidden p-0">
        {channelId ? (
          <WhopElements elements={elements()} appearance={{ theme: { appearance: theme, accentColor: "jade", grayColor: "sand" } }}>
            <Chat accessToken={chats.token} accountId={chats.accountId} channelId={channelId}>
              <ChatElement style={{ height: "min(640px, 70dvh)", width: "100%" }} fallback={<Skeleton className="h-[min(640px,70dvh)] w-full bg-neutral-bg" />} />
            </Chat>
          </WhopElements>
        ) : (
          <div className="flex h-[min(640px,70dvh)] items-center justify-center p-6 text-center text-sm text-ink-muted">Pick a chat, or message a buyer who has paid.</div>
        )}
      </Panel>
    </div>
  );
}
