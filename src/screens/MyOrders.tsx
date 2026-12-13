// "Your orders" (#/me): a buyer signs in with Whop and sees every order they placed, each opening its page and
// chat. Public, like the order page: no Shell, no business switcher.
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useState } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { Loaded, Panel, Pill, SandboxTag } from "@/components/parts";
import { api, useData, type Session } from "@/lib/api";
import { money, whenNY } from "@/lib/format";

export const signInUrl = (next = window.location.hash || "#/") => `/api/auth/login?next=${encodeURIComponent(next)}`;

export function MyOrders() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => void api.session().then(setSession, () => setSession({ enabled: false })), []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-5 px-4 py-6">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          <ProofLogo size={26} title={null} shine={false} />
          <span className="display text-xl">Your orders</span>
        </span>
        {session?.user && (
          <button type="button" className="min-h-11 rounded-full px-3 text-sm text-ink-muted hover:bg-accent" onClick={() => api.signOut().then(setSession)}>
            Sign out
          </button>
        )}
      </header>
      {!session ? null : !session.enabled ? (
        <Panel className="p-5 text-sm text-ink-muted">Signing in isn't set up on this site yet. Open your order from the link the shop sent you.</Panel>
      ) : !session.user ? (
        <Panel className="flex flex-col items-start gap-3 p-5">
          <p className="m-0 font-semibold">See every catering order in one place</p>
          <p className="m-0 text-sm text-ink-muted">Sign in with the Whop account you paid with. Each order opens its details and your chat with the shop.</p>
          <a href={signInUrl("#/me")} className="flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-on-ink no-underline">
            Sign in with Whop
          </a>
        </Panel>
      ) : (
        <OrdersList who={session.user.name ?? (session.user.username ? `@${session.user.username}` : "you")} />
      )}
    </main>
  );
}

function OrdersList({ who }: { who: string }) {
  const orders = useData(useCallback(() => api.myOrders(), []));
  return (
    <>
      <p className="m-0 text-sm text-ink-muted">Signed in with Whop as {who}.</p>
      <Loaded state={orders}>
        {({ orders: list }) =>
          list.length === 0 ? (
            <Panel className="p-5 text-sm text-ink-muted">No orders yet. Orders you place while signed in, or pay for with this Whop account, show here.</Panel>
          ) : (
            <Panel as="div" className="divide-y divide-line">
              {list.map((o) => (
                <a key={o.id} href={o.link ?? undefined} className="flex items-center gap-3 p-4 text-foreground no-underline hover:bg-accent">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {o.businessName}
                      <Pill tone={o.status === "refunded" ? "neutral" : o.status === "done" ? "neutral" : "done"}>{o.status}</Pill>
                      {o.sandbox && <SandboxTag />}
                    </span>
                    <span className="text-sm">{whenNY(o.eventAt)} · {o.fulfilment}</span>
                    <span className="truncate text-sm text-ink-muted">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span>
                  </div>
                  <span className="num font-semibold">{money(o.totalCents)}</span>
                  {o.link && <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-ink-muted" />}
                </a>
              ))}
            </Panel>
          )
        }
      </Loaded>
    </>
  );
}
