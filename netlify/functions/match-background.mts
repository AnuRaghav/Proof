// Track B owns this file. Background function (up to 15 min): matches "found" requests and drafts replies.
// Called at /.netlify/functions/match-background, after every search run (search-background.mts).
import { planMatching } from "../lib/match-run.mts";
import { runAll } from "../lib/autopilot.mts";
import { alertOwner } from "../lib/notify.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems, putItem } from "../lib/store.mts";

export default async () => {
  await ensureSeed();
  const [requests, businesses] = await Promise.all([listItems("requests"), listItems("businesses")]);
  const { updates, alerts } = planMatching(requests, businesses);
  for (const request of updates) await putItem("requests", request);
  for (const { business, request } of alerts) await alertOwner(business, request);
  // New drafts: Autopilot approves the ones that fit each owner's limits.
  await runAll();
  const matched = updates.filter((r) => r.status === "matched").length;
  console.log(`match-background: ${matched} matched, ${updates.length - matched} expired, ${requests.filter((r) => r.status === "found").length - matched} still unmatched`);
};
