import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BusinessProvider } from "@/lib/business";
import { t, dur } from "@/lib/motion";
import { Earnings } from "@/screens/Earnings";
import { Menu } from "@/screens/Menu";
import { OrderPage } from "@/screens/OrderPage";
import { Orders } from "@/screens/Orders";
import { Requests } from "@/screens/Requests";
import { Setup } from "@/screens/Setup";
import { Sources } from "@/screens/Sources";

// Hash routes keep /api free of any SPA rewrite.
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

// Owner pages, inside the Shell. See design/brief-catering-requests.md.
const pages: Record<string, ComponentType> = {
  "/": Requests,
  "/orders": Orders,
  "/menu": Menu,
  "/sources": Sources,
  "/earnings": Earnings,
  "/setup": Setup,
};

export function App() {
  const [route, setRoute] = useState(readRoute);
  const firstPaint = useRef(true);
  useEffect(() => {
    const onHash = () => {
      firstPaint.current = false;
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const enter = firstPaint.current ? false : { opacity: 0, y: 8 };

  // The public order page a buyer opens from a reply: no Shell, no business switcher.
  const order = route.match(/^\/o\/([^/?#]+)/);
  if (order)
    return (
      <MotionConfig reducedMotion="user" transition={t.enter()}>
        <OrderPage draftId={decodeURIComponent(order[1])} />
      </MotionConfig>
    );

  const Page = pages[route] ?? Requests;
  return (
    <MotionConfig reducedMotion="user" transition={t.enter()}>
      <TooltipProvider>
        <BusinessProvider>
          <Shell route={route}>
            <motion.div key={route} initial={enter} animate={{ opacity: 1, y: 0 }} transition={t.enter(dur.medium)}>
              <Page />
            </motion.div>
          </Shell>
        </BusinessProvider>
        <Toaster position="bottom-center" offset={84} />
      </TooltipProvider>
    </MotionConfig>
  );
}
