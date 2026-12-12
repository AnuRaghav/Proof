import { getStore } from "@netlify/blobs";
import { catalog } from "./register.mts";

export { shopTypes, UpdateSchema, type Update } from "./schema.mts";
import { shopTypes, type Update } from "./schema.mts";

export type Config = {
  type: (typeof shopTypes)[number] | null;
  register: "sandbox" | null;
  connectedAt: string | null;
  items: string[];
};

export const emptyConfig: Config = { type: null, register: null, connectedAt: null, items: [] };

const store = () => getStore({ name: "bake-sheets", consistency: "strong" });

export async function readConfig(): Promise<Config> {
  return { ...emptyConfig, ...((await store().get("config", { type: "json" })) ?? {}) };
}

export function applyUpdate(config: Config, update: Update, now = new Date()): Config {
  const next = { ...config, ...update };
  if (update.register !== undefined) {
    next.connectedAt = update.register ? now.toISOString() : null;
    if (!update.items) next.items = update.register ? catalog.map((item) => item.id) : [];
  }
  return next;
}

export const saveConfig = (config: Config) => store().setJSON("config", config);
