// Autopilot, at the top of the Inbox: one switch, the order limit, and what it last did. Turning it on is the
// owner's standing approval within that limit (netlify/lib/autopilot.mts); anything else waits for them.
import { HugeiconsIcon } from "@hugeicons/react";
import { Rocket01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type AutopilotView } from "@/lib/api";
import { useBusiness } from "@/lib/business";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AutopilotBar({ view: v, onChange, showingAll, onShowAll }: { view: AutopilotView; onChange: () => void; showingAll: boolean; onShowAll: (all: boolean) => void }) {
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(String(v.settings.maxOrderCents / 100));
  useEffect(() => setLimit(String(v.settings.maxOrderCents / 100)), [v.settings.maxOrderCents]);
  if (!businessId) return null;

  const s = v.settings;
  const save = async (next: Partial<AutopilotView["settings"]>) => {
    setBusy(true);
    try {
      const { onSince: _, ...rest } = { ...s, ...next };
      await api.decideAutopilot({ businessId, action: "settings", settings: rest });
      if (next.on !== undefined) onShowAll(false);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const cents = Math.round(Number(limit) * 100);
  const last = v.activity[0];

  return (
    <Panel className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 p-4", s.on && "border-down/40")}>
      <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-0 sm:flex-1">
        <span className={cn("size-2.5 shrink-0 rounded-full", s.on ? "bg-down" : "bg-line")} aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{s.on ? "Autopilot is on" : "Autopilot is off"}</span>
          <span className="truncate text-sm text-ink-muted">
            {s.on ? (last ? `${last.text} · ${ago(last.at)}` : "Working through what's waiting.") : "Approves replies, confirms orders and answers routine questions for you."}
          </span>
        </div>
      </div>
      {s.on && (
        <button type="button" onClick={() => onShowAll(!showingAll)} className="text-sm text-ink-muted underline-offset-4 hover:text-foreground hover:underline">
          {showingAll ? "Back to Autopilot view" : "Full inbox"}
        </button>
      )}
      <label className="flex items-center gap-1.5 text-sm text-ink-muted">
        Up to
        <span className="flex items-center rounded-[10px] border border-line px-2">
          $
          <input
            value={limit}
            inputMode="numeric"
            aria-label="Largest order Autopilot approves"
            onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => cents >= 0 && cents !== s.maxOrderCents && save({ maxOrderCents: cents })}
            className="min-h-9 w-14 bg-transparent px-1 text-foreground outline-none"
          />
        </span>
      </label>
      <Button disabled={busy} variant={s.on ? "glass" : "default"} onClick={() => save({ on: !s.on })}>
        <HugeiconsIcon icon={Rocket01Icon} className="size-4" /> {s.on ? "Pause" : "Turn on"}
      </Button>
    </Panel>
  );
}
