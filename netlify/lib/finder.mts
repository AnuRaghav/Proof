// Track A owns this file. One search run for one source: search → skip known → extract → save.
import { getStore } from "@netlify/blobs";
import { requestIdFor, toRequest } from "./extract.mts";
import type { SearchRun, SourceKind } from "./model.mts";
import { getItem, listItems, putItem } from "./store.mts";
import { SOURCES, isSandbox, searchSource } from "./string.mts";

/** Most posts String's extractor reads per run, to bound cost and time (background functions get 15 min). */
const MAX_EXTRACT = 25;

const runs = () => getStore({ name: "runs", consistency: "strong" });

export async function lastRuns(): Promise<Partial<Record<SourceKind, SearchRun>>> {
  const out: Partial<Record<SourceKind, SearchRun>> = {};
  for (const kind of Object.keys(SOURCES) as SourceKind[]) {
    const run = (await runs().get(kind, { type: "json" })) as SearchRun | null;
    if (run) out[kind] = run;
  }
  return out;
}

/** Sources that a run should cover: those switched on, or (sandbox) those with demo posts. */
export const sourcesToSearch = (): SourceKind[] =>
  isSandbox() ? ["social_story", "social_post", "forum"] : (Object.keys(SOURCES) as SourceKind[]).filter((k) => SOURCES[k].on);

export async function runSearch(source: SourceKind, now = new Date()): Promise<SearchRun> {
  const run: SearchRun = { source, at: now.toISOString(), candidates: 0, skipped: 0, rejected: 0, saved: 0, sandbox: isSandbox() };
  try {
    const posts = await searchSource(source);
    run.candidates = posts.length;
    let extracted = 0;
    for (const post of posts) {
      // Already saved (or, in sandbox, already seeded): don't pay to read it again.
      if (await getItem("requests", requestIdFor(post.url))) { run.skipped++; continue; }
      if (isSandbox() && (await alreadySeeded(post.url))) { run.skipped++; continue; }
      if (extracted >= MAX_EXTRACT) { run.skipped++; continue; }
      extracted++;
      const req = await toRequest(post, now).catch((e) => {
        console.error(`finder: couldn't read ${post.url}:`, e);
        return null;
      });
      if (!req) { run.rejected++; continue; }
      await putItem("requests", { ...req, id: isSandbox() ? req.id : requestIdFor(post.url) });
      run.saved++;
    }
  } catch (e) {
    run.error = (e as Error).message.slice(0, 300);
    console.error(`finder: ${source} failed:`, e);
  }
  await runs().setJSON(source, run);
  return run;
}

// The seed stores demo requests under readable ids (req-demo-…), not URL hashes.
async function alreadySeeded(url: string) {
  return (await listItems("requests")).some((r) => r.url === url);
}
