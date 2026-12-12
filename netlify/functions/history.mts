import type { Config } from "@netlify/functions";
import { readConfig } from "../lib/config.mts";
import { baselineCheck } from "../lib/forecast.mts";
import { pastSheets } from "../lib/sheet.mts";

export default async () => {
  const [config, sheets] = await Promise.all([readConfig(), pastSheets()]);
  return Response.json({ sheets, baseline: config.register ? baselineCheck(config.items) : null });
};

export const config: Config = { path: "/api/history", method: "GET" };
