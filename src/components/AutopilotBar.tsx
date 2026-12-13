// Autopilot, at the top of the Inbox: one switch, the order limit, and what it last did. Turning it on is the
// owner's standing approval within that limit (netlify/lib/autopilot.mts); anything else waits for them.
import { HugeiconsIcon } from "@hugeicons/react";
import { Rocket01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { api, type AutopilotView } from "@/lib/api";
import { useBusiness, useBusinessData } from "@/lib/business";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AutopilotBar() {
  const view = useBusinessData(api.autopilot);
  const { businessId } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState("");
  const { reload } = view;
  const v = view.data;
  useEffect(() => {
    if (v) setLimit(String(v.settings.maxOrderCents / 100));
  }, [v?.settings.maxOrderCents]);
  useEffect(() => {
    if (!v?.settings.on) return;
    const id = setInterval(reload, 15_000);
    return () => clearInterval(id);
  }, [v?.settings.on, reload]);
  if (!v || !businessId) return null;

  const s = v.settings;
  const save = async (next: Partial<AutopilotView["settings"]>) => {
    setBusy(true);
    try {
      const { onSince: _, ...rest } = { ...s, ...next };
      await api.decideAutopilot({ businessId, action: "settings", settings: rest });
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const cents = Math.round(Number(limit) * 100);
  const last = v.activity[0];

  return (
    <Panel className={cn("flex flex-col gap-3 p-4", s.on && "border-down/40")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 basis-full items-center gap-3 sm:basis-0 sm:flex-1">
        <span className={cn("size-2.5 shrink-0 rounded-full", s.on ? "bg-down" : "bg-line")} aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{s.on ? "Autopilot is on" : "Autopilot is off"}</span>
          <span className="truncate text-sm text-ink-muted">
            {s.on ? (last ? `${last.text} · ${ago(last.at)}` : "Working through what's waiting.") : "Approves replies, confirms orders and answers routine questions for you."}
          </span>
        </div>
        </div>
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
      </div>

      {(v.needsYou.length > 0 || v.activity.length > 0) && (
        <div className="flex flex-col gap-2 text-sm">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-fit text-ink-muted underline-offset-4 hover:underline">
            {v.needsYou.length > 0 ? `${v.needsYou.length} need${v.needsYou.length === 1 ? "s" : ""} you` : "What it did"} · {open ? "Hide" : "Show"}
          </button>
          {open && (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {[...v.needsYou, ...v.activity.filter((a) => !a.needsYou).slice(0, 5)].map((a) => (
                <li key={a.id} className="flex items-start gap-2">
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", a.needsYou ? "bg-up" : "bg-down")} aria-hidden />
                  {a.href ? <a href={a.href} className="text-foreground">{a.text}</a> : <span>{a.text}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
