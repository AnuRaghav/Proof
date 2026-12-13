// Whop's own chat element over one support chat with a buyer (@whop/elements-react). Used by Messages and Orders.
// The owner writes every message here; Proof sends nothing by itself (CLAUDE.md).
import { loadWhop } from "@whop/elements";
import { Chat, ChatElement, WhopElements } from "@whop/elements-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "@/lib/theme";

// Load Whop's hosted elements once per page, the first time a chat opens.
let whop: ReturnType<typeof loadWhop> | undefined;
const elements = () => (whop ??= loadWhop());

/** Whop's tokens last about an hour; fetch a fresh one before then. */
export const CHAT_TOKEN_REFRESH_MS = 45 * 60_000;

export function BuyerChat({ token, accountId, channelId, height = "min(640px, 70dvh)" }: { token: string; accountId: string; channelId: string; height?: string }) {
  const { theme } = useTheme();
  return (
    <WhopElements elements={elements()} appearance={{ theme: { appearance: theme, accentColor: "jade", grayColor: "sand" } }}>
      <Chat accessToken={token} accountId={accountId} channelId={channelId}>
        <ChatElement style={{ height, width: "100%" }} fallback={<Skeleton className="w-full bg-neutral-bg" style={{ height }} />} />
      </Chat>
    </WhopElements>
  );
}
