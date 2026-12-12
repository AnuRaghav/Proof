import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { t, dur } from "@/lib/motion";
import { Placeholder } from "@/screens/Placeholder";

// Hash routes keep a future /api free of any SPA rewrite.
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

// What each page will hold; see design/brief-catering-requests.md.
const pages: Record<string, { title: string; about: string }> = {
  "/": { title: "Requests", about: "Catering requests String found for this business, with a drafted reply to approve, edit or decline." },
  "/orders": { title: "Orders", about: "Paid and upcoming catering orders, on a calendar and the prep sheet." },
  "/menu": { title: "Catering menu", about: "Trays and packages with price, serves, minimum order and notice needed." },
  "/sources": { title: "Sources", about: "Where String looks for requests (social posts and stories, forums, the web, Yelp, direct) and what each one has found." },
  "/earnings": { title: "Earnings", about: "Requests found, replies sent, orders won and revenue, by source." },
  "/setup": { title: "Setup", about: "What the business makes, where it delivers, its minimums, notice, blocked dates and payouts through Whop." },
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

  return (
    <MotionConfig reducedMotion="user" transition={t.enter()}>
      <TooltipProvider>
        <Shell route={route} subtitle="Union Sq demo · Bakery">
          <motion.div key={route} initial={enter} animate={{ opacity: 1, y: 0 }} transition={t.enter(dur.medium)}>
            <Placeholder {...(pages[route] ?? pages["/"])} />
          </motion.div>
        </Shell>
        <Toaster position="bottom-center" offset={84} />
      </TooltipProvider>
    </MotionConfig>
  );
}
