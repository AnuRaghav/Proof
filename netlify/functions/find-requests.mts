// Track A owns this file. Every hour, starts a search run for each source that is on.
// Stories would run more often, but String can't reach them yet (string.mts, SOURCES).
import type { Config } from "@netlify/functions";
import { sourcesToSearch } from "../lib/finder.mts";

export default async () => {
  const site = process.env.URL;
  if (!site) return console.error("find-requests: no URL to call the background function on");
  await Promise.all(
    sourcesToSearch().map((source) =>
      fetch(`${site}/.netlify/functions/search-background`, { method: "POST", body: JSON.stringify({ source }) }).catch((e) => console.error(`find-requests ${source}:`, e)),
    ),
  );
};

export const config: Config = { schedule: "0 * * * *" };
