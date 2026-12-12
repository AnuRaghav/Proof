import type { Config } from "@netlify/functions";
import { currentSheet, sheetText } from "../lib/sheet.mts";

export default async () => new Response(sheetText(await currentSheet()));

export const config: Config = { path: "/api/forecast", method: "GET" };
