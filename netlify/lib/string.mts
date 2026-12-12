// Track A owns this file. String agents search public posts for catering requests.
import type { RawPost, SourceKind } from "./model.mts";
import { buildSeed } from "./seed.mts";

/** True when STRING_API_KEY is missing, so searches return sandbox posts. */
export const isSandbox = () => !process.env.STRING_API_KEY;

/**
 * Search one source for public posts that might be catering requests.
 *
 * To build (Track A): call String with STRING_API_KEY (see the earlier client with
 * `git show 12928ca:netlify/lib/string.mts`: String answers HTTP 200 even when the target site
 * failed, so check both statuses). Cover social posts, stories (they expire after 24 hours, so
 * search them most often), forums (Reddit NYC first) and the web. Public content only. Return
 * every candidate post: filtering and extraction happen in extract.mts.
 *
 * Sandbox (no key): returns the seed's demo posts for that source, plus one post that isn't a request.
 */
export async function searchSource(source: SourceKind): Promise<RawPost[]> {
  if (!isSandbox()) console.log(`searchSource(${source}): String search not built yet, returning sandbox posts`);
  return buildSeed().posts.filter((post) => post.source === source);
}
