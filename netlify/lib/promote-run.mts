// Advertising (docs/feature-advertising.md). Zach owns this file. Plans and saves a week's ads.
import type { Ad, Business } from "./model.mts";
import { planAds } from "./promote.mts";
import { listItems, putItem } from "./store.mts";
import { readOwnPosts } from "./string.mts";

/** Drafts this week's ads for one business (or none if the week is already planned). Returns the new ads. */
export async function planWeekFor(business: Business, site: string, now = new Date()): Promise<Ad[]> {
  const [requests, pastAds, ownPosts] = await Promise.all([listItems("requests"), listItems("ads"), readOwnPosts(business.socials)]);
  const ads = planAds({ business, requests, ownPosts, pastAds, now, site });
  for (const ad of ads) await putItem("ads", ad);
  return ads;
}
