// Track C owns this file. Business profiles and catering menus.
import type { Config } from "@netlify/functions";
import type { Business, BusinessList } from "../lib/model.mts";
import { BAKERY_ID, ensureSeed } from "../lib/seed.mts";
import { BusinessUpdateSchema, getItem, listItems, putItem } from "../lib/store.mts";

// GET  /api/business            every business (for the switcher), demo bakery first
// GET  /api/business?id=…       one Business
// POST /api/business            create a business from a partial Business (name required); returns it
// POST /api/business?id=…       update it with a partial Business (BusinessUpdateSchema); returns it
// shortcut: no sign-in yet, so anyone with the URL can create or edit any business. Add auth before real businesses use it.
export default async (req: Request) => {
  await ensureSeed();
  const id = new URL(req.url).searchParams.get("id");

  if (req.method === "GET" && !id) {
    const businesses = (await listItems("businesses")).sort((a, b) => Number(b.id === BAKERY_ID) - Number(a.id === BAKERY_ID) || a.name.localeCompare(b.name));
    const body: BusinessList = { businesses: businesses.map(({ id, name, cuisines, sandbox }) => ({ id, name, cuisines, sandbox })) };
    return Response.json(body);
  }

  const existing = id ? await getItem("businesses", id) : null;
  if (id && !existing) return Response.json({ error: "No business with that id" }, { status: 404 });
  if (req.method === "GET") return Response.json(existing);

  const parsed = BusinessUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid update" }, { status: 400 });

  if (existing) return Response.json(await putItem("businesses", { ...existing, ...parsed.data }));

  if (!parsed.data.name?.trim()) return Response.json({ error: "A new business needs a name" }, { status: 400 });
  const created: Business = {
    id: `biz-${crypto.randomUUID().slice(0, 8)}`,
    name: parsed.data.name.trim(),
    cuisines: [],
    location: { lat: 40.7359, lng: -73.9911, label: "" },
    deliveryRadiusMiles: 2,
    menu: [],
    minOrderCents: 0,
    minNoticeHours: 48,
    blockedDates: [],
    sandbox: false,
    ...parsed.data,
  };
  return Response.json(await putItem("businesses", created), { status: 201 });
};

export const config: Config = { path: "/api/business", method: ["GET", "POST"] };
