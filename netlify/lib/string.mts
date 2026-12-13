// Track A owns this file. String finds public posts that might be catering requests.
// String API (docs.usestring.ai, read 2026-12-12): base https://request.usestring.ai/v1, Bearer STRING_API_KEY.
//   POST /integrations/reddit/search  {query, subreddit, sort, time, limit}  → posts (title, body, permalink, createdAt)
//   POST /search                      {query, dateRange, ...}                → {results: [{title, url, snippet, ...}]}
//   POST /fetch                       {url, jsonSchema}                      → the extracted object (see extract.mts)
// String can't reach Instagram/TikTok stories or keyword-search X/Instagram, so stories are off and
// social posts come from web search limited to those sites. Public content only.
import type { AdPlatform, RawPost, SourceKind } from "./model.mts";
import type { OwnPost } from "./promote.mts";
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

/**
 * NYC and Westchester subreddits where people ask for food recommendations. Westchester is where our
 * launch shop is (Ardsley). Town subreddits (r/yonkers, r/WhitePlains, r/Scarsdale, ...) had no catering
 * posts in a year when checked on 2026-12-12, so only these two cover it.
 */
const SUBREDDITS = ["AskNYC", "nyc", "newyorkcity", "Brooklyn", "Queens", "Manhattan", "bronx", "statenisland", "astoria", "williamsburg", "Westchester", "HudsonValley"];
// One query per subreddit: String bills Reddit per row returned ($1 per 1,000 rows).
const REDDIT_QUERY = "catering OR cater OR caterer";
const SOCIAL_SITES = "(site:x.com OR site:threads.net OR site:instagram.com OR site:facebook.com)";
const SOCIAL_QUERIES = ["catering NYC", '"need catering" NYC', '"looking for" caterer NYC', "catering Westchester", '"looking for" caterer Westchester'];
/** Google's "forums" results include Facebook groups and Reddit threads outside the subreddits above. */
const FORUM_QUERIES = ["need a caterer NYC", "catering recommendations NYC event", "looking for catering NYC office", "who caters NYC party", "need a caterer Westchester", "catering recommendations Westchester County"];

export type SourceConfig = { on: boolean; note: string };

export const SOURCES: Record<SourceKind, SourceConfig> = {
  forum: { on: true, note: `Reddit: r/AskNYC, r/nyc, r/Westchester and ${SUBREDDITS.length - 3} more NYC and Hudson Valley subreddits, newest posts this week` },
  social_post: { on: true, note: "Public posts on X, Threads, Instagram and Facebook about NYC and Westchester that Google has indexed this week" },
  web: { on: true, note: "Google's forum results this week for NYC and Westchester: Facebook groups, Reddit and other forums" },
  social_story: { on: false, note: "String can't reach stories yet" },
  yelp: { on: false, note: "Comes from Yelp Request a Quote, not a String search (not connected)" },
  direct: { on: false, note: "Comes from your own order page and messages, not a String search" },
};

// ---- Searching ----

type RedditPost = { title?: string; body?: string | null; permalink?: string; url?: string; createdAt?: string; isNsfw?: boolean; removedBy?: string | null; isStickied?: boolean };
/** A Google result through String. With dateRange set, url is a String redirect link (resolved below). */
type SearchResult = { title?: string; url?: string; snippet?: string; displayText?: string; source?: string };

/** String wraps integration rows in { data: [...] }; accept a bare array or other envelopes too. */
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

/** "3 days ago", "5 hours ago", "1 week ago" in a result's displayText → ISO time. Undefined if absent. */
export function agoToIso(text = "", now = Date.now()): string | undefined {
  const m = text.match(/(\d+)\s*(minute|min|hour|hr|day|week|month)s?\s+ago/i);
  if (!m) return undefined;
  const unit: Record<string, number> = { minute: 60_000, min: 60_000, hour: 3_600_000, hr: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_592_000_000 };
  return new Date(now - Number(m[1]) * unit[m[2].toLowerCase()]).toISOString();
}

/** String's search returns its own redirect links when a date range is set; follow one hop to the real URL. */
export async function resolveLink(url: string): Promise<string> {
  if (!url.startsWith("https://request.usestring.ai/")) return url;
  try {
    const res = await fetch(url, { redirect: "manual", headers: { Authorization: `Bearer ${process.env.STRING_API_KEY}` }, signal: AbortSignal.timeout(10_000) });
    return res.headers.get("location") ?? url;
  } catch {
    return url;
  }
}

async function searchWeb(source: "social_post" | "web", searches: object[]): Promise<RawPost[]> {
  // sortBy "date" empties the results (tried 2026-12-12), so results come in Google's order.
  const results = await Promise.allSettled(searches.map((body) => stringCall("/search", { dateRange: "week", country: "us", language: "en", ...body })));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;
  const found = results.flatMap((r) => (r.status === "fulfilled" ? rows<SearchResult>(r.value) : []));
  const posts = await Promise.all(
    found
      .filter((res) => res.url)
      .map(async (res) => ({
        source,
        url: await resolveLink(res.url!),
        // Results rarely carry a time; "3 days ago" in displayText if present, else when we found it.
        postedAt: agoToIso(res.displayText) ?? new Date().toISOString(),
        text: [res.title, res.snippet].filter(Boolean).join("\n\n"),
      })),
  );
  // A link that didn't resolve can't be opened by the owner or matched to the same post next time.
  return posts.filter((p) => !p.url.startsWith("https://request.usestring.ai/"));
}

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
    : source === "social_post" ? await searchWeb("social_post", SOCIAL_QUERIES.map((q) => ({ query: `${SOCIAL_SITES} ${q}` })))
    : source === "web" ? await searchWeb("web", FORUM_QUERIES.map((query) => ({ query, searchType: "forums" })))
    : [];
  const seen = new Set<string>();
  return posts.filter((p) => p.url && p.text && !seen.has(p.url) && seen.add(p.url));
}

// Pages a site serves to bots instead of the post. String answers 200 for these too, so a capture
// that hits one is dropped rather than shown to the owner as if it were the post.
const BLOCK_MARKERS = [
  /prove your humanity/i,
  /verify (that )?you are (a )?human/i,
  /are you a robot/i,
  /captcha/i,
  /access denied/i,
  /this content isn.t available/i,
  /log in to continue/i,
  /you must (log|sign) in/i,
  /page (you.re looking for|not found)/i,
];

/** The reason a fetched page is a bot wall, login wall or error page, or null if it looks like the post. */
export function blockedReason(statusCode: number, html: string): string | null {
  if (statusCode !== 200) return `the site answered ${statusCode}`;
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  const hit = BLOCK_MARKERS.find((m) => m.test(text));
  return hit ? `the site showed a block page (${text.match(hit)![0]})` : null;
}

/**
 * Screenshot a public post with String (POST /v1/fetch with a screenshot action). Returns the image,
 * or { blocked } when the site served a captcha, login wall or error page instead of the post.
 * Needs STRING_API_KEY; there is no sandbox screenshot.
 */
export async function captureShot(url: string): Promise<{ bytes: Uint8Array; contentType: string } | { blocked: string }> {
  const key = process.env.STRING_API_KEY;
  if (!key) return { blocked: "no STRING_API_KEY set" };
  const res = await fetch("https://request.usestring.ai/v1/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ url, actions: [
      // Close sign-up pop-ups that cover public posts (Threads, Instagram), then let the page settle.
      { type: "press", key: "Escape", onError: "continue" },
      { type: "wait", milliseconds: 1500 },
      { type: "screenshot", quality: 80 },
    ] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`String ${res.status}: ${await res.text()}`);
  const page = (await res.json()) as { statusCode: number; data?: string; screenshot?: { format: string; base64: string } };
  const blocked = blockedReason(page.statusCode, page.data ?? "");
  if (blocked) return { blocked };
  if (!page.screenshot) return { blocked: "String returned no screenshot" };
  return { bytes: Buffer.from(page.screenshot.base64, "base64"), contentType: `image/${page.screenshot.format}` };
}

// ---- The business's own posts (advertising, docs/feature-advertising.md) ----
// String reads public profiles signed out (docs.usestring.ai/sites, read 2026-12-12). It can't post, and
// has no Threads integration, so Threads posts aren't read.
//   POST /integrations/instagram/posts     {handle, pages}   → data[]: caption, url, takenAt
//   POST /integrations/facebookpages/posts {page, pages}     → data[]: text, url, createdAt
//   POST /integrations/x/posts             {account}         → data[]: text, url, createdAt

/** The shop's recent public posts on the accounts it listed, so ads don't repeat them. Sandbox: none. Best effort. */
export async function readOwnPosts(socials: Partial<Record<AdPlatform, string>> = {}): Promise<OwnPost[]> {
  if (isSandbox()) return [];
  const calls: Promise<OwnPost[]>[] = [];
  const read = (platform: AdPlatform, path: string, body: object, text: (r: any) => string | null, at: (r: any) => string | null) =>
    calls.push(
      stringCall(path, body)
        .then((r) => rows<any>(r).flatMap((row) => (text(row) ? [{ platform, text: text(row)!, postedAt: at(row) ?? undefined }] : [])))
        .catch((e: Error) => (console.error(`readOwnPosts ${platform}:`, e.message), [])),
    );
  if (socials.instagram) read("instagram", "/integrations/instagram/posts", { handle: socials.instagram, pages: 1 }, (r) => r.caption, (r) => r.takenAt);
  if (socials.facebook) read("facebook", "/integrations/facebookpages/posts", { page: socials.facebook, pages: 2 }, (r) => r.text, (r) => r.createdAt);
  if (socials.x) read("x", "/integrations/x/posts", { account: socials.x }, (r) => r.text, (r) => r.createdAt);
  return (await Promise.all(calls)).flat();
}
