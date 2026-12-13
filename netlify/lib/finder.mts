// Track A owns this file. One search run for one source: search → skip known → extract → save.
import { getStore } from "@netlify/blobs";
import { requestIdFor, toRequest } from "./extract.mts";
import type { SearchRun, SourceKind } from "./model.mts";
import { getItem, listItems, putItem, putShot } from "./store.mts";
import { SOURCES, captureShot, isSandbox, searchSource } from "./string.mts";

/** Most posts String's extractor reads per run, to bound cost and time (background functions get 15 min). */
const MAX_EXTRACT = 25;

const runs = () => getStore({ name: "runs", consistency: "strong" });

/** Saves a run's status for the Sources page. Never fails the run itself. */
async function saveRun(source: SourceKind, run: SearchRun) {
  try {
    await runs().setJSON(source, run);
  } catch (e) {
    console.error("finder: couldn't save the run:", (e as Error).message);
  }
}

/** What a run needs from storage. Swappable so tests run without Blobs. */
export type FinderStore = {
  /** Saved already (or, in sandbox, seeded under a readable id). */
  isSaved: (id: string, url: string) => Promise<boolean>;
  /** Turned down on an earlier run, so not worth paying String to read again. */
  wasRejected: (id: string) => Promise<boolean>;
  rememberRejected: (id: string, url: string, at: string) => Promise<void>;
  save: (request: Parameters<typeof putItem<"requests">>[1]) => Promise<{ id: string }>;
};

// Rejections live in the "runs" store under rejected/<request id>. Posts older than 14 days are dropped
// before extraction anyway, so these never need reading again; they are kept only to skip.
const blobFinderStore: FinderStore = {
  isSaved: async (id, url) => Boolean(await getItem("requests", id)) || (isSandbox() && (await listItems("requests")).some((r) => r.url === url)),
  wasRejected: async (id) => (await runs().get(`rejected/${id}`)) !== null,
  rememberRejected: async (id, url, at) => void (await runs().setJSON(`rejected/${id}`, { url, at })),
  save: (request) => putItem("requests", request),
};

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

export async function runSearch(source: SourceKind, now = new Date(), store: FinderStore = blobFinderStore, onSaved = attachShot): Promise<SearchRun> {
  const run: SearchRun = { source, at: now.toISOString(), candidates: 0, skipped: 0, rejected: 0, saved: 0, sandbox: isSandbox() };
  // Mark it running so the Sources page can say "Searching…"; overwritten with the result below.
  await saveRun(source, { ...run, running: true });
  try {
    const posts = await searchSource(source);
    run.candidates = posts.length;
    let extracted = 0;
    for (const post of posts) {
      const id = requestIdFor(post.url);
      // Saved before, or turned down before: don't pay String to read it again.
      if (await store.isSaved(id, post.url)) { run.skipped++; continue; }
      if (await store.wasRejected(id)) { run.skipped++; continue; }
      if (extracted >= MAX_EXTRACT) { run.skipped++; continue; }
      extracted++;
      let req;
      try {
        req = await toRequest(post, now);
      } catch (e) {
        // String or the network failed: not a verdict on the post, so it gets another try next run.
        console.error(`finder: couldn't read ${post.url}:`, e);
        run.rejected++;
        continue;
      }
      if (!req) {
        run.rejected++;
        await store.rememberRejected(id, post.url, now.toISOString());
        continue;
      }
      const saved = await store.save({ ...req, id: isSandbox() ? req.id : id });
      run.saved++;
      if (!isSandbox()) await onSaved(saved.id, post.url);
    }
  } catch (e) {
    run.error = (e as Error).message.slice(0, 300);
    console.error(`finder: ${source} failed:`, e);
  }
  await saveRun(source, run);
  return run;
}

/** Best effort: a screenshot of the post for the owner to check. Block pages and failures are skipped. */
async function attachShot(requestId: string, url: string) {
  const shot = await captureShot(url).catch((e: Error) => ({ blocked: e.message }));
  if ("blocked" in shot) return console.log(`finder: no screenshot of ${url}: ${shot.blocked}`);
  await putShot(requestId, shot.bytes, shot.contentType);
  const request = await getItem("requests", requestId);
  if (request) await putItem("requests", { ...request, screenshotUrl: `/api/shot?request=${encodeURIComponent(requestId)}` });
}
