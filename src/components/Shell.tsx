import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { ChartHistogramIcon, InboxIcon, Rocket01Icon, Moon02Icon, Notebook01Icon, ShoppingBag01Icon, Store01Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { WhopAccount } from "@/components/WhopAccount";
import { spring } from "@/lib/motion";
import { useWaitingCount } from "@/lib/requests";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; short?: string; icon: IconSvgElement; desktopOnly?: boolean; also?: string[] };

const nav: NavItem[] = [
  { href: "/autopilot", label: "Autopilot", icon: Rocket01Icon },
  { href: "/", label: "Inbox", icon: InboxIcon, also: ["/leads", "/promote", "/messages"] },
  { href: "/orders", label: "Orders", icon: ShoppingBag01Icon },
  { href: "/menu", label: "Catering menu", icon: Notebook01Icon, desktopOnly: true },
  { href: "/earnings", label: "Earnings", icon: ChartHistogramIcon, desktopOnly: true },
  { href: "/setup", label: "Setup", icon: Store01Icon },
];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const next = theme === "light" ? "dark" : "light";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      className={cn("no-print flex size-11 items-center justify-center rounded-full text-foreground transition-colors duration-[var(--dur-micro)] hover:bg-accent", className)}
    >
      <HugeiconsIcon icon={theme === "light" ? Moon02Icon : Sun03Icon} className="size-5" />
    </button>
  );
}

const isActive = (route: string, item: NavItem) => (item.href === "/" ? route === "/" || Boolean(item.also?.includes(route)) : route.startsWith(item.href));

/** The number of replies waiting, on the Requests tab. */
function Badge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn("num inline-flex min-w-5 items-center justify-center rounded-full bg-up px-1.5 text-[11px] font-bold leading-5 text-background", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function Shell({ route, children }: { route: string; children: ReactNode }) {
  const waiting = useWaitingCount();
  const label = (item: NavItem) => (item.href === "/" && waiting ? `${item.label}, ${waiting} waiting` : undefined);
  return (
    <div className="relative min-h-dvh md:flex">
      <aside className="glass no-print sticky top-2.5 m-2.5 mr-0 hidden h-[calc(100dvh-20px)] w-[212px] shrink-0 flex-col gap-[18px] rounded-[18px] px-2.5 py-3.5 md:flex">
        <a href="#/" className="flex items-center gap-2 px-1.5 text-foreground no-underline">
          <ProofLogo size={30} title={null} shine={false} />
          <span className="display block text-xl leading-none">Proof</span>
        </a>
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {nav.map((item) => {
            const active = isActive(route, item);
            return (
              <a
                key={item.href}
                href={`#${item.href}`}
                aria-current={active ? "page" : undefined}
                aria-label={label(item)}
                className={cn(
                  "relative flex min-h-10 items-center gap-2.5 rounded-[10px] px-2.5 text-sm text-foreground no-underline transition-colors duration-[var(--dur-micro)]",
                  active ? "font-semibold text-on-ink" : "hover:bg-accent",
                )}
              >
                {active && <motion.span layoutId="nav-desktop" transition={spring.snappy} className="absolute inset-0 rounded-[10px] bg-ink" />}
                <HugeiconsIcon icon={item.icon} className="relative size-[18px]" />
                <span className="relative">{item.label}</span>
                {item.href === "/" && <Badge count={waiting} className="relative ml-auto" />}
              </a>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <WhopAccount />
          <ThemeToggle className="self-start" />
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-6">{children}</div>

      <nav
        aria-label="Main"
        className="glass no-print fixed inset-x-3.5 bottom-[calc(14px+env(safe-area-inset-bottom))] z-20 grid h-[58px] grid-cols-4 rounded-[29px] p-1.5 md:hidden"
      >
        {nav
          .filter((item) => !item.desktopOnly)
          .map((item) => {
            const active = isActive(route, item);
            return (
              <a
                key={item.href}
                href={`#${item.href}`}
                aria-current={active ? "page" : undefined}
                aria-label={label(item)}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 rounded-[23px] text-[11px] no-underline",
                  active ? "font-bold text-foreground" : "font-medium text-ink-muted",
                )}
              >
                {active && <motion.span layoutId="nav-phone" transition={spring.snappy} className="absolute inset-0 rounded-[23px] bg-surface-3" />}
                <span className="relative">
                  <HugeiconsIcon icon={item.icon} className="size-5" />
                  {item.href === "/" && <Badge count={waiting} className="absolute -top-1.5 left-3.5" />}
                </span>
                <span className="relative">{item.short ?? item.label}</span>
              </a>
            );
          })}
      </nav>
    </div>
  );
}

// Phone header: logo and name. The sidebar carries these on desktop.
export function PhoneHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="flex h-11 items-center justify-between md:hidden">
      <div className="flex items-center gap-1.5">
        <ProofLogo size={28} title={null} shine={false} />
        <span className="display text-[21px] tracking-[-0.01em]">Proof</span>
      </div>
      <div className="flex items-center gap-1">
        {right}
        <WhopAccount compact />
        <ThemeToggle className="-mr-2" />
      </div>
    </header>
  );
}
