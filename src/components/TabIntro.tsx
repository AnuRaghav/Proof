import type { ReactNode } from "react";

/** One line saying what an Inbox tab is for, with its main action beside it. */
export function TabIntro({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <p className="m-0 max-w-[58ch] text-sm text-ink-muted">{text}</p>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
