// Track C owns this file. Business profiles and catering menus.
import type { Config } from "@netlify/functions";
import { authEnabled, canManage, isTeamMember, ownedBusiness, sessionUser } from "../lib/auth.mts";
import type { Business, BusinessList } from "../lib/model.mts";
import { BAKERY_ID, ensureSeed } from "../lib/seed.mts";
import { BusinessUpdateSchema, listItems, putItem } from "../lib/store.mts";
import { isSandbox, syncPromoCodes } from "../lib/whop.mts";

// GET  /api/business            the businesses this person may run (for the switcher), demo bakery first
// GET  /api/business?id=…       one Business
// POST /api/business            create a business from a partial Business (name required); returns it
// POST /api/business?id=…       update it with a partial Business (BusinessUpdateSchema); returns it
//   firstOrderPercentOff sets the first-order offer: Proof makes its codes in Whop (0 turns them off).
//   deposit: null turns deposits off.
// Until Sign in with Whop is set up (WHOP_CLIENT_ID), anyone with the URL can create or edit any business.
// Once it is, real businesses are only seen and changed by their owners (netlify/lib/auth.mts).
export default async (req: Request) => {
  await ensureSeed();
  const id = new URL(req.url).searchParams.get("id");
  const user = sessionUser(req);

  if (req.method === "GET" && !id) {
    const businesses = (await listItems("businesses"))
      .filter((b) => canManage(user, b))
      .sort((a, b) => Number(b.id === BAKERY_ID) - Number(a.id === BAKERY_ID) || a.name.localeCompare(b.name));
    const body: BusinessList = { businesses: businesses.map(({ id, name, cuisines, sandbox }) => ({ id, name, cuisines, sandbox })) };
    return Response.json(body);
  }

  const existing = id ? await ownedBusiness(req, id) : null;
  if (existing instanceof Response) return existing;
  if (req.method === "GET") return Response.json(existing);

  const parsed = BusinessUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid update" }, { status: 400 });
  const { firstOrderPercentOff, deposit, ...fields } = parsed.data;

  // Only someone on a Whop account's team may point a business's payouts at it.
  const newWhop = fields.whopCompanyId?.trim();
  if (newWhop && newWhop !== existing?.whopCompanyId && authEnabled() && !isSandbox()) {
    if (!user) return Response.json({ error: "Sign in with Whop to connect a Whop account." }, { status: 401 });
    if (!(await isTeamMember(newWhop, user.id).catch(() => false))) return Response.json({ error: "Your Whop account isn't on that business's team." }, { status: 403 });
  }

  let next: Business;
  if (existing) {
    next = { ...existing, ...fields };
  } else {
    if (!fields.name?.trim()) return Response.json({ error: "A new business needs a name" }, { status: 400 });
    if (authEnabled() && !user) return Response.json({ error: "Sign in with Whop to add a business." }, { status: 401 });
    next = {
      id: `biz-${crypto.randomUUID().slice(0, 8)}`,
      cuisines: [],
      location: { lat: 40.7359, lng: -73.9911, label: "" },
      deliveryRadiusMiles: 2,
      menu: [],
      minOrderCents: 0,
      minNoticeHours: 48,
      blockedDates: [],
      sandbox: false,
      ...fields,
      name: fields.name.trim(),
      ...(user && { ownerWhopUserIds: [user.id] }),
    };
  }
  if (deposit === null) delete next.deposit;
  else if (deposit) next.deposit = deposit;

  if (firstOrderPercentOff !== undefined) {
    try {
      const codes = await syncPromoCodes(next, firstOrderPercentOff);
      if (codes.length) next.promoCodes = codes;
      else delete next.promoCodes;
    } catch (e) {
      console.error("business: Whop refused the promo codes", e);
      return Response.json({ error: `Whop couldn't make the codes. ${(e as Error).message}` }, { status: 502 });
    }
  }
  return Response.json(await putItem("businesses", next), { status: existing ? 200 : 201 });
};

export const config: Config = { path: "/api/business", method: ["GET", "POST"] };
