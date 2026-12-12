// Track A owns this file. String finds public posts that might be catering requests.
// String API (docs.usestring.ai, read 2026-12-12): base https://request.usestring.ai/v1, Bearer STRING_API_KEY.
//   POST /integrations/reddit/search  {query, subreddit, sort, time, limit}  → posts (title, body, permalink, createdAt)
//   POST /search                      {query, dateRange, ...}                → {results: [{title, url, snippet, ...}]}
//   POST /fetch                       {url, jsonSchema}                      → the extracted object (see extract.mts)
// String can't reach Instagram/TikTok stories or keyword-search X/Instagram, so stories are off and
// social posts come from web search limited to those sites. Public content only.
import type { RawPost, SourceKind } from "./model.mts";
import { buildSeed } from "./seed.mts";

/** True when STRING_API_KEY is missing, so searches return sandbox posts. */
export const isSandbox = () => !process.env.STRING_API_KEY;

const BASE = "https://request.usestring.ai/v1";

/** Calls String. Throws with String's own message on failure (including 429 rate limits). */
export async function stringCall<T = unknown>(path: string, body: unknown, timeoutMs = 45_000): Promise<T> {
  const key = process.env.STRING_API_KEY;
  if (!key) throw new Error("STRING_API_KEY is not set");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new Error(`String ${path} ${res.status}: ${json?.message ?? json?.error ?? text.slice(0, 200)}`);
  return json as T;
}

// ---- Where to look (tune here) ----

/** NYC subreddits where people ask for food recommendations. */
const SUBREDDITS = ["AskNYC", "nyc", "newyorkcity", "Brooklyn", "Queens", "Manhattan", "bronx", "statenisland", "astoria", "williamsburg"];
// One query per subreddit: String bills Reddit per row returned ($1 per 1,000 rows).
const REDDIT_QUERY = "catering OR cater OR caterer";
const SOCIAL_SITES = "(site:x.com OR site:threads.net OR site:instagram.com OR site:facebook.com)";
const WEB_QUERIES = ['"looking for" catering NYC', '"need a caterer" NYC', '"catering recommendations" NYC', '"cater" "office" NYC breakfast OR lunch'];

export type SourceConfig = { on: boolean; note: string };

export const SOURCES: Record<SourceKind, SourceConfig> = {
  forum: { on: true, note: `Reddit: r/${SUBREDDITS.slice(0, 4).join(", r/")} and ${SUBREDDITS.length - 4} more NYC subreddits, newest posts this week` },
  social_post: { on: true, note: "Public posts on X, Threads, Instagram and Facebook that Google has indexed this week" },
  web: { on: true, note: "Web search for NYC catering requests this week (forums, event pages)" },
  social_story: { on: false, note: "String can't reach stories yet" },
  yelp: { on: false, note: "Comes from Yelp Request a Quote, not a String search (not connected)" },
  direct: { on: false, note: "Comes from your own order page and messages, not a String search" },
};

// ---- Searching ----

type RedditPost = { title?: string; body?: string | null; permalink?: string; url?: string; createdAt?: string; isNsfw?: boolean; removedBy?: string | null; isStickied?: boolean };
type SearchResult = { title?: string; url?: string; snippet?: string; date?: string; publishedDate?: string };

/** String sometimes wraps rows; accept a bare array or common envelopes. */
const rows = <T,>(r: any): T[] => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.rows) ? r.rows : Array.isArray(r?.results) ? r.results : []);

const redditUrl = (p: RedditPost) => (p.permalink?.startsWith("http") ? p.permalink : p.permalink ? `https://www.reddit.com${p.permalink}` : (p.url ?? ""));

async function searchReddit(): Promise<RawPost[]> {
  const calls = SUBREDDITS.map((subreddit) => ({ query: REDDIT_QUERY, subreddit, sort: "new", time: "week", limit: 25 }));
  const results = await Promise.allSettled(calls.map((body) => stringCall("/integrations/reddit/search", body)));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  return results.flatMap((r) =>
    r.status === "fulfilled"
      ? rows<RedditPost>(r.value)
          .filter((p) => !p.isNsfw && !p.removedBy && !p.isStickied)
          // Post text only: no author or profile data is kept.
          .map((p) => ({ source: "forum" as const, url: redditUrl(p), postedAt: p.createdAt ?? new Date().toISOString(), text: [p.title, p.body].filter(Boolean).join("\n\n").slice(0, 2000) }))
      : [],
  );
}

async function searchWeb(source: "social_post" | "web", queries: string[]): Promise<RawPost[]> {
  const results = await Promise.allSettled(queries.map((query) => stringCall("/search", { query, dateRange: "week", sortBy: "date", country: "us", language: "en" })));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  return results.flatMap((r) =>
    r.status === "fulfilled"
      ? rows<SearchResult>(r.value).map((res) => ({
          source,
          url: res.url ?? "",
          // Search results rarely carry a post time; fall back to when we found it.
          postedAt: parseDate(res.publishedDate ?? res.date) ?? new Date().toISOString(),
          text: [res.title, res.snippet].filter(Boolean).join("\n\n"),
        }))
      : [],
  );
}

const parseDate = (s?: string) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : undefined);

/**
 * Search one source for public posts that might be catering requests. Every candidate is returned;
 * extract.mts decides which are real requests. Deduped by URL within the run.
 * Sandbox (no key): the seed's demo posts for that source, plus one post that isn't a request.
 */
export async function searchSource(source: SourceKind): Promise<RawPost[]> {
  if (isSandbox()) return buildSeed().posts.filter((post) => post.source === source);
  if (!SOURCES[source].on) return [];
  const posts =
    source === "forum" ? await searchReddit()
    : source === "social_post" ? await searchWeb("social_post", WEB_QUERIES.slice(0, 3).map((q) => `${SOCIAL_SITES} ${q}`))
    : source === "web" ? await searchWeb("web", WEB_QUERIES)
    : [];
  const seen = new Set<string>();
  return posts.filter((p) => p.url && p.text && !seen.has(p.url) && seen.add(p.url));
}
