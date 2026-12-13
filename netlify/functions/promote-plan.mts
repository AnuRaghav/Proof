// Advertising (docs/feature-advertising.md). Zach owns this file.
// Every Monday at 9am New York (14:00 UTC; 10am in summer), drafts the week's ads for every business.
// Nothing is posted: the owner approves each ad on the Promote screen and posts it.
import type { Config } from "@netlify/functions";
import { planWeekFor } from "../lib/promote-run.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems } from "../lib/store.mts";

export default async () => {
  await ensureSeed();
  const site = process.env.URL ?? "";
  for (const business of await listItems("businesses")) {
    const ads = await planWeekFor(business, site).catch((e: Error) => (console.error(`promote-plan ${business.name}:`, e.message), []));
    console.log(`promote-plan: ${business.name}: ${ads.length} ads drafted`);
  }
};

export const config: Config = { schedule: "0 14 * * 1" };
