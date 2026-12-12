import type { Config } from "@netlify/functions";
import { currentReport } from "../lib/report.mts";

export default async () => Response.json(await currentReport());

export const config: Config = { path: "/api/report", method: "GET" };
