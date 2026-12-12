// Shared (Phase 0). Resets the sandbox data so the demo's relative times are fresh.
import type { Config } from "@netlify/functions";
import { resetSeed } from "../lib/seed.mts";

// POST /api/seed   wipes businesses, requests, orders and outcomes, then writes the sandbox data again.
// shortcut: no sign-in, and it deletes everything in those stores. Fine while all data is sandbox;
// remove or protect it before real businesses use Proof.
export default async () => {
  await resetSeed();
  return Response.json({ reseeded: true });
};

export const config: Config = { path: "/api/seed", method: "POST" };
