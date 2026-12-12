import type { Config } from "@netlify/functions";
import { applyUpdate, readConfig, saveConfig, UpdateSchema } from "../lib/config.mts";
import { catalog, salesBetween } from "../lib/register.mts";
import { addDays, nyDate } from "../lib/dates.mts";

// shortcut: no sign-in, anyone with the URL can change the one demo shop; add auth before real shops use it
export default async (req: Request) => {
  if (req.method === "POST") {
    const parsed = UpdateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    await saveConfig(applyUpdate(await readConfig(), parsed.data));
  }
  const config = await readConfig();
  const today = nyDate();
  const week = config.register ? salesBetween(addDays(today, -6), today) : [];
  return Response.json({
    config,
    catalog: config.register
      ? catalog.map(({ base, ...item }) => ({ ...item, last7: week.reduce((n, d) => n + d.items[item.id], 0) }))
      : [],
    importedDays: config.register ? 56 : 0,
  });
};

export const config: Config = { path: "/api/shop", method: ["GET", "POST"] };
