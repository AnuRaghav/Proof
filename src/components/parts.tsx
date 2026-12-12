import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { signed, tone } from "@/lib/format";
import { PhoneHeader } from "@/components/Shell";

export function Panel({ className, children, as: As = "section", ...rest }: { className?: string; children: ReactNode; as?: "section" | "div" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn("glass rounded-[16px] md:rounded-[14px]", className)} {...rest}>
      {children}
    </As>
  );
}

export function PanelHead({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-9 items-center justify-between px-3.5">
      <h2 className="label m-0 font-normal">{title}</h2>
      {action}
    </div>
  );
}

export function Chip({ value, suffix = "" }: { value: number; suffix?: string }) {
  const t = tone(value);
  return (
    <span
      className={cn(
        "num inline-block min-w-7 rounded-[6px] px-1.5 py-0.5 text-center text-xs font-medium",
        t === "up" && "bg-up-bg text-up",
        t === "down" && "bg-down-bg text-down",
        t === "neutral" && "bg-neutral-bg text-ink-muted",
      )}
    >
      {signed(value)}
      {suffix}
    </span>
  );
}

export function Sparkline({ values, width = 64, height = 18 }: { values: number[]; width?: number; height?: number }) {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const step = (width - 4) / (values.length - 1);
  const pts = values.map((v, i) => [2 + i * step, height - 2 - ((v - min) / span) * (height - 4)]);
  const [lx, ly] = pts.at(-1)!;
  return (
    <svg aria-hidden width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--ink)" strokeOpacity=".6" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2" fill="var(--ink)" />
    </svg>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-3.5" aria-busy="true" aria-label="Loading">
      {[...Array(rows)].map((_, i) => (
        <Skeleton key={i} className="h-6 rounded-md bg-neutral-bg" />
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Panel className="flex flex-wrap items-center gap-3 p-4" role="alert">
      <HugeiconsIcon icon={Alert02Icon} className="size-5 text-down" />
      <p className="m-0 flex-1 text-sm">
        Couldn't load this page. {message}
      </p>
      <Button variant="glass" onClick={onRetry}>
        Try again
      </Button>
    </Panel>
  );
}

export function SandboxTag() {
  return (
    <span className="num inline-flex items-center rounded-[6px] bg-neutral-bg px-2 py-0.5 text-[10.5px] tracking-[0.06em] uppercase">
      Sandbox
    </span>
  );
}

/** Page frame every screen uses: phone header, title, optional line under it. */
export function Page({ title, about, action, children }: { title: string; about?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-3.5 pt-3.5 md:px-5 md:pt-5">
      <PhoneHeader />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="display m-0 text-[32px] leading-[1.1] font-normal md:text-[38px]">{title}</h1>
          {about && <p className="m-0 max-w-[60ch] text-sm text-ink-muted">{about}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

/** Loading, error and "no data" handling for a useData result, so screens only render the data. */
export function Loaded<T>({ state, children }: { state: { data?: T; error?: string; loading: boolean; reload: () => void }; children: (data: T) => ReactNode }) {
  if (state.error) return <ErrorNote message={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return <Panel><LoadingRows /></Panel>;
  return <>{children(state.data)}</>;
}

/** Small status pill. "needs" = mustard (new, needs you, money); "done" = awning green (matched, sent, paid). */
export function Pill({ tone = "neutral", children }: { tone?: "needs" | "done" | "neutral"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "num inline-flex items-center rounded-[6px] px-2 py-0.5 text-[10.5px] tracking-[0.06em] uppercase",
        tone === "needs" && "bg-up-bg text-up",
        tone === "done" && "bg-down-bg text-down",
        tone === "neutral" && "bg-neutral-bg text-ink-muted",
      )}
    >
      {children}
    </span>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-[10px] border border-line bg-surface-2 px-3 text-sm text-foreground placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-ring";

/** A labelled form field with an optional hint. */
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}
