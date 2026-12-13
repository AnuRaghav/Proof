// A buyer's own orders, for "Your orders" (#/me). Needs Sign in with Whop: orders placed while signed in, or
// paid with that Whop account.
import type { Config } from "@netlify/functions";
import { authEnabled, sessionUser } from "../lib/auth.mts";
import { buyerLink } from "../lib/buyer-texts.mts";
import type { MyOrders } from "../lib/model.mts";
import { listItems } from "../lib/store.mts";

// GET /api/my-orders → MyOrders
export default async (req: Request) => {
  if (!authEnabled()) return Response.json({ error: "Sign in with Whop isn't set up on this site." }, { status: 404 });
  const user = sessionUser(req);
  if (!user) return Response.json({ error: "Sign in with Whop to see your orders." }, { status: 401 });
  const [orders, businesses] = await Promise.all([listItems("orders"), listItems("businesses")]);
  const mine = orders.filter((o) => o.buyerUserId === user.id || o.whopUserId === user.id).sort((a, b) => b.eventAt.localeCompare(a.eventAt));
  const view: MyOrders = {
    orders: await Promise.all(
      mine.map(async (o) => {
        const b = businesses.find((x) => x.id === o.businessId);
        const name = (id: string) => b?.menu.find((m) => m.id === id)?.name ?? "Catering";
        return {
          id: o.id,
          businessName: b?.name ?? "A business",
          eventAt: o.eventAt,
          items: o.items.map((i) => ({ name: name(i.menuItemId), quantity: i.quantity })),
          totalCents: o.totalCents,
          fulfilment: o.fulfilment,
          status: o.status,
          link: await buyerLink(o),
          ...(o.sandbox && { sandbox: true }),
        };
      }),
    ),
  };
  return Response.json(view);
};

export const config: Config = { path: "/api/my-orders", method: "GET" };
