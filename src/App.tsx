import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { t, dur } from "@/lib/motion";
import { Placeholder } from "@/screens/Placeholder";

// Hash routes keep a future /api free of any SPA rewrite.
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

const titles: Record<string, string> = {
  "/": "Tonight",
  "/requests": "Requests",
  "/menu": "Catering menu",
  "/channels": "Channels",
  "/earnings": "Earnings",
  "/setup": "Setup",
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
            <Placeholder title={titles[route] ?? "Tonight"} />
          </motion.div>
        </Shell>
        <Toaster position="bottom-center" offset={84} />
      </TooltipProvider>
    </MotionConfig>
  );
}
