// Track C owns this file. The public order page a buyer opens from the reply link (#/o/<draftId>).
// Basic Phase 0 version: add editable quantities, pickup or delivery, and pay (Whop or sandbox).
import { useCallback } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { Loaded, Panel, SandboxTag } from "@/components/parts";
import { api, useData } from "@/lib/api";
import { money, whenNY } from "@/lib/format";

export function OrderPage({ draftId }: { draftId: string }) {
  const view = useData(useCallback(() => api.checkout(draftId), [draftId]));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-3.5 py-6">
      <Loaded state={view}>
        {(v) => (
          <>
            <div className="flex items-center gap-2">
              <h1 className="display m-0 text-[30px] leading-[1.1] font-normal">{v.business.name}</h1>
              {v.sandbox && <SandboxTag />}
            </div>
            <p className="m-0 text-sm text-ink-muted">
              {v.request.eventAt ? `Catering for your event on ${whenNY(v.request.eventAt)}` : "Catering for your event"}
              {v.request.headcount ? ` · ${v.request.headcount} people` : ""}
            </p>
            <Panel as="div" className="divide-y divide-line text-sm">
              {v.draft.items.map((i) => {
                const item = v.business.menu.find((m) => m.id === i.menuItemId);
                return (
                  <div key={i.menuItemId} className="flex justify-between gap-3 p-4">
                    <span>{i.quantity} × {item?.name ?? i.menuItemId}</span>
                    <span className="num">{item ? money(item.priceCents * i.quantity) : ""}</span>
                  </div>
                );
              })}
              <div className="flex justify-between p-4 font-semibold">
                <span>Total</span>
                <span className="num">{money(v.draft.totalCents)}</span>
              </div>
            </Panel>
            <p className="m-0 text-sm text-ink-muted">Paying isn't built yet. No account needed when it is.</p>
          </>
        )}
      </Loaded>
      <footer className="mt-auto flex items-center gap-1.5 text-xs text-ink-muted">
        <ProofLogo size={18} title={null} shine={false} /> Sent through Proof
      </footer>
    </main>
  );
}
