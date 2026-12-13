// Track B. Which requests need the owner, and in what order. Shared by the Requests page and the nav's count.
import { useCallback, useEffect, useState } from "react";
import { api, type RequestForBusiness } from "@/lib/api";
import { useBusiness } from "@/lib/business";

/** A drafted reply the owner hasn't decided on, for a request that can still be won. */
export const needsOwner = (r: RequestForBusiness) => r.match.draft?.status === "drafted" && r.request.status !== "expired";

/** When a request stops being winnable: the story disappears (24 h) or the event starts. */
export function expiresAt(r: RequestForBusiness): number {
  const story = r.request.source === "social_story" ? Date.parse(r.request.postedAt) + 24 * 3_600_000 : Infinity;
  const event = r.request.wants.eventAt ? Date.parse(r.request.wants.eventAt) : Infinity;
  return Math.min(story, event);
}

/** Soonest to expire first; requests with no deadline last, newest first. */
export const bySoonest = (a: RequestForBusiness, b: RequestForBusiness) => expiresAt(a) - expiresAt(b) || b.request.foundAt.localeCompare(a.request.foundAt);

const CHANGED = "proof:requests-changed";
/** Tell the nav's count that a decision changed what's waiting. */
export const requestsChanged = () => window.dispatchEvent(new Event(CHANGED));

/** How many replies are waiting for the owner. Refreshes every minute, on decisions and when the tab is shown again. */
export function useWaitingCount(): number {
  const { businessId } = useBusiness();
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    if (!businessId) return;
    api.requests(businessId).then((r) => setCount(r.requests.filter(needsOwner).length), () => {});
  }, [businessId]);
  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    const onVisible = () => document.visibilityState === "visible" && load();
    window.addEventListener(CHANGED, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener(CHANGED, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);
  return count;
}
