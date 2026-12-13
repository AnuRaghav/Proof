// Makes it plain to a buyer that Whop runs the money side: the checkout, refunds and the chat with the shop.
// Only states what Proof actually sends through Whop (netlify/lib/whop.mts).
import { HugeiconsIcon } from "@hugeicons/react";
import { BubbleChatIcon, CreditCardIcon, RefreshIcon, SecurityLockIcon } from "@hugeicons/core-free-icons";
import { Panel } from "@/components/parts";
import { cn } from "@/lib/utils";

/** "Payment by Whop": a small badge for the top of the page. */
export function WhopBadge({ sandbox, className }: { sandbox?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs", className)}>
      <HugeiconsIcon icon={SecurityLockIcon} className="size-3.5" />
      Payment by <strong className="font-semibold">Whop</strong>
      {sandbox && <span className="text-ink-muted">(demo)</span>}
    </span>
  );
}

/** What Whop handles for this order, by the pay button. */
export function WhopTrust({ shop, sandbox }: { shop: string; sandbox?: boolean }) {
  const rows = [
    { icon: CreditCardIcon, text: "You pay on Whop's secure checkout. No account needed." },
    { icon: BubbleChatIcon, text: `After paying, you can message ${shop} about your order through Whop.` },
    { icon: RefreshIcon, text: "Refunds go back to you through Whop." },
  ];
  return (
    <Panel className="flex flex-col gap-2.5 p-4">
      <p className="m-0 flex items-center gap-2 text-sm font-semibold">
        <HugeiconsIcon icon={SecurityLockIcon} className="size-4" /> Checkout by Whop
      </p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-ink-muted">
        {rows.map((r) => (
          <li key={r.text} className="flex items-start gap-2">
            <HugeiconsIcon icon={r.icon} className="mt-0.5 size-4 shrink-0" /> {r.text}
          </li>
        ))}
      </ul>
      {sandbox && <p className="m-0 text-xs text-ink-muted">Demo order: Whop's checkout is simulated here and no money moves.</p>}
    </Panel>
  );
}
