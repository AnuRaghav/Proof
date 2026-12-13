// Scheduled: every 10 minutes, Autopilot does a pass for each business that has it on (lib/autopilot.mts).
// It also runs straight after matching, payments and buyer messages, so this is the catch-all.
import type { Config } from "@netlify/functions";
import { runAll } from "../lib/autopilot.mts";

export default async () => {
  await runAll();
};

export const config: Config = { schedule: "*/10 * * * *" };
