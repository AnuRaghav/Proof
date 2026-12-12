// Track C owns this file. Basic Phase 0 version: add the calendar and prep sheet per the brief (Orders).
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { foundWhere, money, whenNY } from "@/lib/format";

export function Orders() {
  const orders = useBusinessData(api.orders);
  const business = useBusinessData(api.business);
  return (
    <Page title="Orders" about="Paid and upcoming catering orders. Calendar and prep sheet still to build.">
      <Loaded state={orders}>
        {({ orders: list }) => (
          <Loaded state={business}>
            {(b) => (
              <Panel as="div" className="divide-y divide-line">
                {list.length === 0 && <p className="m-0 p-4 text-sm text-ink-muted">No orders yet.</p>}
                {list.map((o) => (
                  <div key={o.id} className="flex flex-col gap-1 p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{whenNY(o.eventAt)}</strong>
                      <Pill tone={o.status === "paid" ? "done" : "neutral"}>{o.status}</Pill>
                      {o.sandbox && <SandboxTag />}
                    </div>
                    <span>{o.items.map((i) => `${i.quantity} × ${b.menu.find((m) => m.id === i.menuItemId)?.name ?? i.menuItemId}`).join(", ")}</span>
                    <span className="text-ink-muted">
                      {o.fulfilment} · <span className="num">{money(o.totalCents)}</span> · found {foundWhere[o.source]}
                    </span>
                  </div>
                ))}
              </Panel>
            )}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}
