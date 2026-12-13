// One page for winning catering: people asking (Requests), events that will need food (Leads), posts saying
// the business caters (Posts), and chats with buyers on Whop (Messages). Each tab has its own address.
import { motion } from "motion/react";
import { useEffect, useState, type ComponentType } from "react";
import { AutopilotBar } from "@/components/AutopilotBar";
import { AutopilotFocus } from "@/components/AutopilotFocus";
import { Page } from "@/components/parts";
import { api } from "@/lib/api";
import { useBusinessData } from "@/lib/business";
import { spring } from "@/lib/motion";
import { needsOwner } from "@/lib/requests";
import { cn } from "@/lib/utils";
import { LeadsTab } from "@/screens/Leads";
import { MessagesTab } from "@/screens/Messages";
import { PostsTab } from "@/screens/Promote";
import { RequestsTab } from "@/screens/Requests";

export const INBOX_TABS: { route: string; label: string; Tab: ComponentType }[] = [
  { route: "/", label: "Requests", Tab: RequestsTab },
  { route: "/leads", label: "Leads", Tab: LeadsTab },
  { route: "/promote", label: "Posts", Tab: PostsTab },
  { route: "/messages", label: "Messages", Tab: MessagesTab },
];

export function Inbox({ route }: { route: string }) {
  const current = INBOX_TABS.find((t) => t.route === route) ?? INBOX_TABS[0];
  const counts = useNeedsYou();
  const autopilot = useBusinessData(api.autopilot);
  const [showAll, setShowAll] = useState(false);
  const on = Boolean(autopilot.data?.settings.on);
  const { reload } = autopilot;
  useEffect(() => {
    if (!on) return;
    const id = setInterval(reload, 15_000);
    return () => clearInterval(id);
  }, [on, reload]);

  // While Autopilot runs, the Inbox shows only what needs the owner and the orders it filled.
  if (on && !showAll)
    return (
      <Page title="Inbox">
        <AutopilotBar view={autopilot.data!} onChange={reload} showingAll={false} onShowAll={setShowAll} />
        <AutopilotFocus view={autopilot.data!} onChange={reload} />
      </Page>
    );
  return (
    <Page title="Inbox">
      {autopilot.data && <AutopilotBar view={autopilot.data} onChange={reload} showingAll={showAll} onShowAll={setShowAll} />}
      <nav aria-label="Inbox" className="-mt-1 flex w-full gap-1 overflow-x-auto border-b border-line">
        {INBOX_TABS.map((t) => {
          const active = t === current;
          const n = counts[t.route] ?? 0;
          return (
            <a
              key={t.route}
              href={`#${t.route}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-11 shrink-0 items-center gap-2 px-3 text-[15px] no-underline transition-colors",
                active ? "font-semibold text-foreground" : "text-ink-muted hover:text-foreground",
              )}
            >
              {t.label}
              {n > 0 && <span className="num rounded-full bg-up-bg px-1.5 text-xs text-up">{n}</span>}
              {active && <motion.span layoutId="inbox-tab" transition={spring.snappy} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
            </a>
          );
        })}
      </nav>
      <current.Tab />
    </Page>
  );
}

/** How many items wait on the owner in each tab. */
function useNeedsYou(): Record<string, number> {
  const requests = useBusinessData(api.requests);
  const leads = useBusinessData(api.leads);
  const ads = useBusinessData(api.ads);
  return {
    "/": requests.data?.requests.filter(needsOwner).length ?? 0,
    "/leads": leads.data?.leads.filter((l) => (l.match.email?.status ?? "drafted") === "drafted").length ?? 0,
    "/promote": ads.data?.ads.filter((a) => a.status === "drafted").length ?? 0,
  };
}
