import { z } from "zod";
import { catalog } from "./register.mts";

// Shared by the shop endpoint and the browser, so it must not import server-only code.
export const shopTypes = ["bakery", "coffee", "dessert", "boba", "grocer", "gift", "cart", "other"] as const;

export const UpdateSchema = z
  .object({
    type: z.enum(shopTypes),
    register: z.enum(["sandbox"]).nullable(),
    items: z.array(z.enum(catalog.map((item) => item.id) as [string, ...string[]])).max(catalog.length),
  })
  .partial()
  .strict();

export type Update = z.infer<typeof UpdateSchema>;
