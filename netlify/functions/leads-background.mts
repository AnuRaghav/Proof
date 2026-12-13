// Leads (docs/feature-leads.md). Background function (up to 15 min): one lead search with String.
// Called at /.netlify/functions/leads-background, by "Find leads now" and by find-leads (daily).
import { runLeadSearch } from "../lib/lead-run.mts";
import { ensureSeed } from "../lib/seed.mts";

export default async (req: Request) => {
  await ensureSeed();
  const site = process.env.URL ?? new URL(req.url).origin;
  const run = await runLeadSearch(site);
  console.log(`leads-background: ${run.candidates} pages from String, ${run.saved} saved, ${run.rejected} not events, ${run.skipped} skipped${run.error ? `, error: ${run.error}` : ""}`);
};
