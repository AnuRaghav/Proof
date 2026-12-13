import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { ChartHistogramIcon, InboxIcon, Megaphone01Icon, Moon02Icon, Notebook01Icon, RadarIcon, ShoppingBag01Icon, Store01Icon, Sun03Icon, Target02Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { ProofLogo } from "@/components/ProofLogo";
import { spring } from "@/lib/motion";
import { useBusiness } from "@/lib/business";
import { useWaitingCount } from "@/lib/requests";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; short?: string; icon: IconSvgElement; desktopOnly?: boolean };

const nav: NavItem[] = [
  { href: "/", label: "Requests", icon: InboxIcon },
  { href: "/orders", label: "Orders", icon: ShoppingBag01Icon },
  { href: "/menu", label: "Catering menu", icon: Notebook01Icon, desktopOnly: true },
  { href: "/promote", label: "Promote", icon: Megaphone01Icon },
  { href: "/leads", label: "Leads", icon: Target02Icon },
  { href: "/sources", label: "Sources", icon: RadarIcon },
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

const isActive = (route: string, href: string) => (href === "/" ? route === "/" : route.startsWith(href));

/** Which business the app shows. No sign-in yet, so anyone can switch. */
export function BusinessSwitcher({ className }: { className?: string }) {
  const { businessId, businesses, setBusinessId } = useBusiness();
  if (businesses.length < 2) return null;
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="sr-only">Viewing as</span>
      <select
        value={businessId ?? ""}
        onChange={(e) => setBusinessId(e.target.value)}
        className="min-h-11 w-full rounded-[10px] border border-line bg-surface-2 px-2.5 text-sm text-foreground"
      >
        {businesses.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {b.sandbox ? " (sandbox)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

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
  const { business } = useBusiness();
  const waiting = useWaitingCount();
  const label = (item: NavItem) => (item.href === "/" && waiting ? `${item.label}, ${waiting} waiting` : undefined);
  const subtitle = business ? `${business.name}${business.sandbox ? " · Sandbox" : ""}` : "Loading…";
  return (
    <div className="relative min-h-dvh md:flex">
      <aside className="glass no-print sticky top-2.5 m-2.5 mr-0 hidden h-[calc(100dvh-20px)] w-[212px] shrink-0 flex-col gap-[18px] rounded-[18px] px-2.5 py-3.5 md:flex">
        <a href="#/" className="flex items-center gap-2 px-1.5 text-foreground no-underline">
          <ProofLogo size={30} title={null} shine={false} />
          <span>
            <span className="display block text-xl leading-none">Proof</span>
            <span className="label mt-1 block text-[10px]">{subtitle}</span>
          </span>
        </a>
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {nav.map((item) => {
            const active = isActive(route, item.href);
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
        <BusinessSwitcher className="mt-auto" />
        <ThemeToggle className="self-start" />
      </aside>

      <div className="min-w-0 flex-1 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-6">{children}</div>

      <nav
        aria-label="Main"
        className="glass no-print fixed inset-x-3.5 bottom-[calc(14px+env(safe-area-inset-bottom))] z-20 grid h-[58px] grid-cols-6 rounded-[29px] p-1.5 md:hidden"
      >
        {nav
          .filter((item) => !item.desktopOnly)
          .map((item) => {
            const active = isActive(route, item.href);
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

// Phone header: logo, name, business switcher. The sidebar carries these on desktop.
export function PhoneHeader({ right }: { right?: ReactNode }) {
  const { business, businesses } = useBusiness();
  return (
    <>
    <header className="flex h-11 items-center justify-between md:hidden">
      <div className="flex items-center gap-1.5">
        <ProofLogo size={28} title={null} shine={false} />
        <span className="display text-[21px] tracking-[-0.01em]">Proof</span>
        {business?.sandbox && <span className="num rounded-[6px] bg-neutral-bg px-2 py-[3px] text-[10.5px] tracking-[0.06em] uppercase">Sandbox</span>}
      </div>
      <div className="flex items-center gap-1">
        {right}
        <ThemeToggle className="-mr-2" />
      </div>
    </header>
    {businesses.length > 1 && <BusinessSwitcher className="md:hidden" />}
    </>
  );
}
