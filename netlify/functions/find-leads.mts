// Leads (docs/feature-leads.md). Every morning at 7am New York (12:00 UTC), starts a lead search.
// Events are posted weeks ahead, so once a day is enough.
import type { Config } from "@netlify/functions";

export default async () => {
  const site = process.env.URL;
  if (!site) return console.error("find-leads: URL isn't set, so the background search can't be started");
  const res = await fetch(`${site}/.netlify/functions/leads-background`, { method: "POST", body: "{}" }).catch((e: Error) => e);
  console.log(`find-leads: ${res instanceof Error ? `couldn't start: ${res.message}` : `started (${res.status})`}`);
};

export const config: Config = { schedule: "0 12 * * *" };
