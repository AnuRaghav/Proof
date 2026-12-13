// Track B owns this file. The requests matched to one business, with that business's draft.
import type { Config } from "@netlify/functions";
import type { RequestsResponse } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { listItems } from "../lib/store.mts";

// GET /api/requests?business=…   newest first. Other businesses' matches are left out.
export default async (req: Request) => {
  await ensureSeed();
  const businessId = new URL(req.url).searchParams.get("business");
  if (!businessId) return Response.json({ error: "Say which business: ?business=" }, { status: 400 });

  const requests: RequestsResponse["requests"] = [];
  for (const { matches, ...request } of await listItems("requests")) {
    // Orders from the business's own page need no reply; they show on Orders once paid.
    if (request.fromPage) continue;
    const match = matches.find((m) => m.businessId === businessId);
    if (match) requests.push({ request, match });
  }
  requests.sort((a, b) => b.request.foundAt.localeCompare(a.request.foundAt));
  return Response.json({ requests } satisfies RequestsResponse);
};

export const config: Config = { path: "/api/requests", method: "GET" };
