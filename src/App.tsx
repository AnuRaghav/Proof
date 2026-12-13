import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BusinessProvider } from "@/lib/business";
import { t, dur } from "@/lib/motion";
import { Earnings } from "@/screens/Earnings";
import { Menu } from "@/screens/Menu";
import { MyOrders } from "@/screens/MyOrders";
import { OrderDetail } from "@/screens/OrderDetail";
import { OrderPage } from "@/screens/OrderPage";
import { Orders } from "@/screens/Orders";
import { Inbox, INBOX_TABS } from "@/screens/Inbox";
import { ShopPage } from "@/screens/ShopPage";
import { Setup } from "@/screens/Setup";

// Hash routes keep /api free of any SPA rewrite.
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

// Owner pages, inside the Shell. See design/brief-catering-requests.md.
const pages: Record<string, ComponentType> = {
  "/orders": Orders,
  "/menu": Menu,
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

  // A buyer's own orders, after signing in with Whop: public, like the order page.
  if (route === "/me")
    return (
      <MotionConfig reducedMotion="user" transition={t.enter()}>
        <MyOrders />
        <Toaster position="bottom-center" />
      </MotionConfig>
    );

  // The business's own order page, where its ads send buyers: public, like the order page.
  const shop = route.match(/^\/b\/([^/?#]+)(?:\?ad=([^&#]+))?/);
  if (shop)
    return (
      <MotionConfig reducedMotion="user" transition={t.enter()}>
        <ShopPage businessId={decodeURIComponent(shop[1])} adId={shop[2] && decodeURIComponent(shop[2])} />
      </MotionConfig>
    );

  const Page = pages[route];
  // One order's page, inside the Shell like Orders.
  const orderPage = route.match(/^\/orders\/([^/?#]+)/);
  return (
    <MotionConfig reducedMotion="user" transition={t.enter()}>
      <TooltipProvider>
        <BusinessProvider>
          <Shell route={route}>
            <motion.div key={Page || orderPage ? route : "inbox"} initial={enter} animate={{ opacity: 1, y: 0 }} transition={t.enter(dur.medium)}>
              {orderPage ? <OrderDetail orderId={decodeURIComponent(orderPage[1])} /> : Page ? <Page /> : <Inbox route={INBOX_TABS.some((t) => t.route === route) ? route : "/"} />}
            </motion.div>
          </Shell>
        </BusinessProvider>
        <Toaster position="bottom-center" offset={84} />
      </TooltipProvider>
    </MotionConfig>
  );
}
