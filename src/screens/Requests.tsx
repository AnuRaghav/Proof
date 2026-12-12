// Track B owns this file. Basic Phase 0 version: designs it properly per the brief (Requests).
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loaded, Page, Panel, Pill, SandboxTag } from "@/components/parts";
import { api, type Business, type Decision, type RequestForBusiness } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago, foundWhere, money, whenNY } from "@/lib/format";

export function Requests() {
  const requests = useBusinessData(api.requests);
  const business = useBusinessData(api.business);
  return (
    <Page title="Requests" about="Catering requests String found for this business, with a drafted reply to approve, edit or decline.">
      <Loaded state={requests}>
        {({ requests: list }) => (
          <Loaded state={business}>
            {(b) => {
              const waiting = list.filter((r) => r.match.draft?.status === "drafted");
              return (
                <>
                  <p className="m-0 text-lg">{waiting.length === 1 ? "1 new request for you" : `${waiting.length} new requests for you`}</p>
                  {list.length === 0 && <Panel className="p-4 text-sm text-ink-muted">No requests yet. String is still searching.</Panel>}
                  {list.map((r) => <RequestCard key={r.request.id} item={r} business={b} onChange={requests.reload} />)}
                </>
              );
            }}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}

function RequestCard({ item: { request, match }, business, onChange }: { item: RequestForBusiness; business: Business; onChange: () => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState(false);
  const draft = match.draft;
  const name = (id: string) => business.menu.find((m) => m.id === id)?.name ?? id;
  const storyEnds = request.source === "social_story" ? Date.parse(request.postedAt) + 86_400_000 : null;

  const decide = async (action: Decision["action"], message?: string) => {
    if (!businessId) return;
    setBusy(true);
    try {
      await api.decide({ requestId: request.id, businessId, action, message });
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span>
          Found {foundWhere[request.source]}, posted {ago(request.postedAt)}
        </span>
        {storyEnds && storyEnds > Date.now() && <Pill tone="needs">Disappears in {Math.max(1, Math.floor((storyEnds - Date.now()) / 3_600_000))} h</Pill>}
        {draft && <Pill tone={draft.status === "drafted" ? "needs" : draft.status === "declined" ? "neutral" : "done"}>{draft.status}</Pill>}
        {request.sandbox && <SandboxTag />}
      </div>
      <p className="m-0 text-base">“{request.text}”</p>
      <p className="m-0 text-sm text-ink-muted">
        Understood: {[request.wants.food, request.wants.headcount && `${request.wants.headcount} people`, request.wants.eventAt && whenNY(request.wants.eventAt), request.wants.place, ...request.wants.diets].filter(Boolean).join(" · ")}
      </p>
      <p className="m-0 text-sm">Why it matched: {match.reasons.join(" · ")}</p>
      {match.warnings?.map((w) => (
        <p key={w} className="m-0 text-sm text-up">
          Warning: {w}
        </p>
      ))}
      {draft && (
        <div className="flex flex-col gap-1 rounded-[10px] bg-neutral-bg p-3 text-sm">
          <p className="m-0">{draft.message}</p>
          <p className="m-0 text-ink-muted">
            {draft.items.map((i) => `${i.quantity} × ${name(i.menuItemId)}`).join(", ")} · <span className="num">{money(draft.totalCents)}</span>
          </p>
          {draft.paymentUrl && <p className="m-0 text-ink-muted">Order link: {draft.paymentUrl}</p>}
        </div>
      )}
      {draft?.status === "drafted" && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => decide("approve")}>Approve</Button>
          <Button variant="glass" disabled={busy} onClick={() => { const m = window.prompt("Edit the reply", draft.message); if (m) decide("edit", m); }}>Edit</Button>
          <Button variant="ghost" disabled={busy} onClick={() => decide("decline")}>Decline</Button>
        </div>
      )}
      {draft?.status === "approved" && (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              navigator.clipboard?.writeText(`${draft.message} ${draft.paymentUrl ?? ""}`.trim());
              window.open(request.url, "_blank", "noopener");
            }}
          >
            Copy reply and open post
          </Button>
          <Button variant="glass" disabled={busy} onClick={() => decide("sent")}>I posted it</Button>
        </div>
      )}
    </Panel>
  );
}
