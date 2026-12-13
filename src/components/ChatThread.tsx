// One chat thread: bubbles, and a message box that grows with what's typed. Used on both sides of a sandbox chat:
// the owner's order page and the buyer's paid order page. Live chats use Whop's own element (BuyerChat) instead.
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUp02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { OrderThread } from "@/lib/api";
import { whenNY } from "@/lib/format";
import { cn } from "@/lib/utils";

type Message = OrderThread["messages"][number];

const minutes = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 60_000;

export function ChatThread({
  messages,
  me,
  them,
  onSend,
  placeholder,
  note,
  empty,
}: {
  messages: Message[];
  me: Message["from"];
  /** Shown over the first message in each run from the other side. */
  them: string;
  /** Sends the text; throw to keep it in the box. */
  onSend: (text: string) => Promise<void>;
  placeholder: string;
  note?: ReactNode;
  /** What to show before anyone has written. `fill` puts text in the box for the user to edit. */
  empty: (fill: (text: string) => void) => ReactNode;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // Braces matter: newer browsers return a promise from scrollIntoView, and an effect must return nothing.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  // The box grows with what's typed, up to about five lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await onSend(text.trim());
      setText("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };
  const ready = Boolean(text.trim()) && !sending;
  const fill = (t: string) => {
    setText(t);
    box.current?.focus();
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="m-auto flex w-full flex-col items-center gap-3 text-center">{empty(fill)}</div>
        ) : (
          <div className="mt-auto flex flex-col gap-1">
            {messages.map((m, i) => {
              const mine = m.from === me;
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const firstOfRun = !prev || prev.from !== m.from || minutes(prev.at, m.at) > 5;
              const lastOfRun = !next || next.from !== m.from || minutes(m.at, next.at) > 5;
              return (
                <div key={i} className={cn("flex flex-col", mine ? "items-end" : "items-start", lastOfRun && "mb-2")}>
                  {!mine && firstOfRun && <span className="mb-1 px-1 text-[11px] text-ink-muted">{them}</span>}
                  <div
                    className={cn(
                      "max-w-[85%] rounded-[18px] px-3.5 py-2 text-sm leading-snug whitespace-pre-wrap",
                      mine ? "bg-ink text-on-ink" : "bg-surface-3 text-ink",
                      lastOfRun && (mine ? "rounded-br-[6px]" : "rounded-bl-[6px]"),
                    )}
                  >
                    {m.text}
                  </div>
                  {lastOfRun && <span className="mt-1 px-1 text-[11px] text-ink-muted">{whenNY(m.at)}</span>}
                </div>
              );
            })}
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        className="flex flex-col gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="flex items-end gap-2 rounded-[22px] border border-line bg-surface-3/40 py-1.5 pr-1.5 pl-4 focus-within:border-line-strong">
          <textarea
            ref={box}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={5000}
            placeholder={placeholder}
            aria-label={placeholder}
            className="max-h-32 min-h-8 flex-1 resize-none self-center border-0 bg-transparent py-1 text-sm leading-6 outline-none placeholder:text-ink-muted"
          />
          <button
            type="submit"
            disabled={!ready}
            aria-label="Send"
            className={cn("flex size-9 shrink-0 items-center justify-center rounded-full transition-colors", ready ? "bg-ink text-on-ink" : "bg-surface-3 text-ink-muted")}
          >
            <HugeiconsIcon icon={ArrowUp02Icon} className="size-[18px]" />
          </button>
        </div>
        {note && (
          <p className="m-0 flex items-center gap-1.5 px-1 text-[11px] text-ink-muted">
            <HugeiconsIcon icon={InformationCircleIcon} className="size-3.5 shrink-0" />
            {note}
          </p>
        )}
      </form>
    </>
  );
}

/** Polls `load` every `ms` while the page is visible: new messages from the other side show up without a reload. */
export function usePoll(load: () => void, ms = 8000) {
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, ms);
    return () => clearInterval(id);
  }, [load, ms]);
}
