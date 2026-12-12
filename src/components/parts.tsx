import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { signed, tone } from "@/lib/format";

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
      Sandbox register
    </span>
  );
}
