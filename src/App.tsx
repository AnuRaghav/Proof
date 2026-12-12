import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { t, dur } from "@/lib/motion";
import { History } from "@/screens/History";
import { Menu } from "@/screens/Menu";
import { SandboxConnect, SetupChecklist, SetupItems, SetupRegister, SetupType } from "@/screens/Setup";
import { Signals } from "@/screens/Signals";
import { Tomorrow } from "@/screens/Tomorrow";

// Hash routes keep the Netlify functions under /api free of any SPA rewrite.
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

const shellPages: Record<string, () => React.JSX.Element> = {
  "/": Tomorrow,
  "/signals": Signals,
  "/history": History,
  "/menu": Menu,
  "/setup": SetupChecklist,
};

const steps: Record<string, () => React.JSX.Element> = {
  "/setup/type": SetupType,
  "/setup/register": SetupRegister,
  "/setup/register/sandbox": SandboxConnect,
  "/setup/items": SetupItems,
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

  const Step = steps[route];
  const Page = shellPages[route] ?? Tomorrow;
  const enter = firstPaint.current ? false : { opacity: 0, y: 8 };

  return (
    <MotionConfig reducedMotion="user" transition={t.enter()}>
      <TooltipProvider>
        {Step ? (
          <motion.div key={route} initial={enter} animate={{ opacity: 1, y: 0 }} transition={t.enter(dur.medium)}>
            <Step />
          </motion.div>
        ) : (
          <Shell route={route} subtitle="Union Sq demo · Bakery">
            <motion.div key={route} initial={enter} animate={{ opacity: 1, y: 0 }} transition={t.enter(dur.medium)}>
              <Page />
            </motion.div>
          </Shell>
        )}
        <Toaster position="bottom-center" offset={84} />
      </TooltipProvider>
    </MotionConfig>
  );
}
