import type { Config } from "@netlify/functions";
import { currentReport, sheetText } from "../lib/report.mts";

export default async () => {
  const report = await currentReport();
  return new Response(sheetText(report.sheet, report.forecast));
};

export const config: Config = { path: "/api/forecast", method: "GET" };
