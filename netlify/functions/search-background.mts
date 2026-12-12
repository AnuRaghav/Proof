// Track A owns this file. Background function (up to 15 min): searches one source, or all of them.
// Called at /.netlify/functions/search-background with a JSON body { source?: SourceKind }.
import type { SourceKind } from "../lib/model.mts";
import { runSearch, sourcesToSearch } from "../lib/finder.mts";

export default async (req: Request) => {
  const { source } = (await req.json().catch(() => ({}))) as { source?: SourceKind };
  const sources = source ? [source] : sourcesToSearch();
  let saved = 0;
  for (const s of sources) {
    const run = await runSearch(s);
    saved += run.saved;
    console.log(`search-background ${s}: ${run.candidates} found by String, ${run.saved} saved, ${run.rejected} not requests, ${run.skipped} skipped${run.error ? `, error: ${run.error}` : ""}`);
  }
  // New requests: start matching (Track B).
  if (saved > 0) {
    const site = process.env.URL ?? new URL(req.url).origin;
    await fetch(`${site}/.netlify/functions/match-background`, { method: "POST" }).catch((e) => console.error("couldn't start matching:", e));
  }
};
