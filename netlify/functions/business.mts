// Track C owns this file. Business profiles and catering menus.
import type { Config } from "@netlify/functions";
import type { BusinessList } from "../lib/model.mts";
import { BAKERY_ID, ensureSeed } from "../lib/seed.mts";
import { BusinessUpdateSchema, getItem, listItems, putItem } from "../lib/store.mts";

// GET /api/business            every business (for the switcher)
// GET /api/business?id=…       one Business
// POST /api/business?id=…      update it with a partial Business (BusinessUpdateSchema); returns the Business
// shortcut: no sign-in yet, so anyone with the URL can edit any business. Add auth before real businesses use it.
export default async (req: Request) => {
  await ensureSeed();
  const id = new URL(req.url).searchParams.get("id");

  if (!id) {
    if (req.method !== "GET") return Response.json({ error: "Say which business: ?id=" }, { status: 400 });
    // The demo bakery first (it is the app's default), then by name.
    const businesses = (await listItems("businesses")).sort((a, b) => Number(b.id === BAKERY_ID) - Number(a.id === BAKERY_ID) || a.name.localeCompare(b.name));
    const body: BusinessList = { businesses: businesses.map(({ id, name, cuisines, sandbox }) => ({ id, name, cuisines, sandbox })) };
    return Response.json(body);
  }

  const business = await getItem("businesses", id);
  if (!business) return Response.json({ error: "No business with that id" }, { status: 404 });
  if (req.method === "GET") return Response.json(business);

  const parsed = BusinessUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid update" }, { status: 400 });
  return Response.json(await putItem("businesses", { ...business, ...parsed.data }));
};

export const config: Config = { path: "/api/business", method: ["GET", "POST"] };
