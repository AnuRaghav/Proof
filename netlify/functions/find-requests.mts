// Track A owns this file. Starts a search run for each source, every hour.
import type { Config } from "@netlify/functions";

// To build (Track A): for each source that is on, start search-background (POST to
// /.netlify/functions/search-background with { source }). Stories run more often than the rest.
export default async () => {
  console.log("find-requests: not built yet");
};

export const config: Config = { schedule: "0 * * * *" };
