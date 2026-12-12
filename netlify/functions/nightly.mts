import type { Config } from "@netlify/functions";
import { tomorrow } from "../lib/dates.mts";
import { buildSheet, saveSheet } from "../lib/sheet.mts";

export default async () => {
  await saveSheet(await buildSheet(tomorrow()));
  return new Response("saved");
};

// 01:00 UTC is 8pm in New York in winter and 9pm in summer.
export const config: Config = { schedule: "0 1 * * *" };
