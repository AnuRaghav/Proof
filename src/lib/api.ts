// One typed client function per API endpoint. Types come from netlify/lib/model.mts.
// Shared file: tracks may add to it, not rename or remove (BUILD_PLAN.md, "Contracts").
import { useCallback, useEffect, useState } from "react";
import type {
  AdDecision,
  AdsResponse,
  AutopilotDecision,
  AutopilotView,
  BuyerChats,
  MyOrders,
  BuyerMessage,
  BuyerChatView,
  BuyerReply,
  Business,
  BusinessList,
  CheckoutRequest,
  CheckoutStart,
  CheckoutView,
  Decision,
  LeadDecision,
  LeadsResponse,
  Order,
  OrderAction,
  OrderDetail,
  OrdersResponse,
  OrderThread,
  RequestForBusiness,
  RequestsResponse,
  ShopOrder,
  Session,
  ShopView,
  SourcesResponse,
} from "../../netlify/lib/model.mts";

export type * from "../../netlify/lib/model.mts";

/**
 * Setup edits: any Business field except id and sandbox (matches BusinessUpdateSchema in store.mts).
 * Owners and codes are set by the server: send firstOrderPercentOff (0 turns the offer off), and deposit: null to stop deposits.
 */
export type BusinessUpdate = Partial<Omit<Business, "id" | "sandbox" | "ownerWhopUserIds" | "promoCodes" | "deposit">> & {
  deposit?: Business["deposit"] | null;
  firstOrderPercentOff?: number;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `The server answered ${res.status}. Try again in a moment.`);
  return body as T;
}

const post = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const q = encodeURIComponent;

export const api = {
  /** Every business, for the switcher. */
  businesses: () => request<BusinessList>("/api/business"),
  business: (id: string) => request<Business>(`/api/business?id=${q(id)}`),
  updateBusiness: (id: string, update: BusinessUpdate) => post<Business>(`/api/business?id=${q(id)}`, update),
  /** Requests matched to a business, newest first, each with that business's draft. */
  requests: (businessId: string) => request<RequestsResponse>(`/api/requests?business=${q(businessId)}`),
  /** Approve, edit, decline, or mark a draft sent. */
  decide: (decision: Decision) => post<RequestForBusiness>("/api/decide", decision),
  orders: (businessId: string) => request<OrdersResponse>(`/api/orders?business=${q(businessId)}`),
  /** Refund a buyer through Whop, or bill a deposit order's balance with a Whop invoice. */
  orderAction: (action: OrderAction) => post<Order>("/api/orders", action),
  /** Whether Sign in with Whop is on, and who is signed in. Sign in by going to /api/auth/login. */
  session: () => request<Session>("/api/auth"),
  signOut: () => post<Session>("/api/auth/logout", {}),
  /** A signed-in buyer's own orders (#/me). */
  myOrders: () => request<MyOrders>("/api/my-orders"),
  /** Per-source counts over the last 30 days, and recent finds (Sources and Earnings). */
  sources: (businessId: string) => request<SourcesResponse>(`/api/sources?business=${q(businessId)}`),
  /** Start a String search run now, for every source that is on. */
  searchNow: () => post<{ started: string[] }>("/api/sources", {}),
  /** The public order page's data. Only approved or sent drafts. */
  checkout: (draftId: string) => request<CheckoutView>(`/api/checkout?draft=${q(draftId)}`),
  /** Start paying: a Whop url to open, or (sandboxPay) the order it created. */
  startCheckout: (order: CheckoutRequest) => post<CheckoutStart>("/api/checkout", order),
  /** The owner's message to a paying buyer, through Whop chat. Sandbox orders send nothing. */
  messageBuyer: (message: BuyerMessage) => post<{ sent: boolean; sandbox: boolean; thread?: OrderThread }>("/api/message", message),
  /** The buyer's side of the chat about their paid order; k is the private key from their link. */
  buyerChat: (draftId: string, k: string) => request<BuyerChatView>(`/api/buyer-chat?draft=${q(draftId)}&k=${q(k)}`),
  /** A sandbox buyer's reply to the business. */
  buyerReply: (reply: BuyerReply) => post<BuyerChatView>("/api/buyer-chat", reply),
  /** One order with its request and, for sandbox orders, the owner's messages. */
  orderDetail: (businessId: string, orderId: string) => request<OrderDetail>(`/api/orders?business=${q(businessId)}&order=${q(orderId)}`),
  /** Autopilot: settings, the lifecycle view, and a run on demand. */
  autopilot: (businessId: string) => request<AutopilotView>(`/api/autopilot?business=${q(businessId)}`),
  decideAutopilot: (decision: AutopilotDecision) => post<AutopilotView>("/api/autopilot", decision),
  /** A Whop chat token and the business's buyer chats, for the Messages tab. */
  buyerChats: (businessId: string) => request<BuyerChats>(`/api/whop-chat?business=${q(businessId)}`),
  /** Opens the Whop chat with a paid order's buyer (sends nothing). */
  openBuyerChat: (businessId: string, orderId: string) => post<{ channelId: string }>("/api/whop-chat", { businessId, orderId }),
  /** Create a business; name is required. */
  createBusiness: (fields: BusinessUpdate & { name: string }) => post<Business>("/api/business", fields),
  /** Wipes and rewrites the sandbox data (demo reset). */
  reseed: () => post<{ reseeded: true }>("/api/seed", {}),
  // Advertising (docs/feature-advertising.md)
  ads: (businessId: string) => request<AdsResponse>(`/api/promote?business=${q(businessId)}`),
  decideAd: (decision: AdDecision) => post<AdsResponse>("/api/promote", decision),
  shop: (businessId: string, adId?: string) => request<ShopView>(`/api/shop?business=${q(businessId)}${adId ? `&ad=${q(adId)}` : ""}`),
  startShopOrder: (order: ShopOrder) => post<{ draftId: string }>("/api/shop", order),
  // Leads (docs/feature-leads.md)
  leads: (businessId: string) => request<LeadsResponse>(`/api/leads?business=${q(businessId)}`),
  /** Approve, edit, decline or mark sent an offer email; add a lead from a link; or start a search. */
  decideLead: (decision: LeadDecision) => post<LeadsResponse>("/api/leads", decision),
  searchLeads: () => post<{ started: true }>("/api/leads", { action: "search" }),
};

/** Loads on mount and whenever `load` changes; wrap `load` in useCallback. */
export function useData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    load().then(
      (data) => setState({ data, loading: false }),
      (e: Error) => setState((s) => ({ ...s, error: e.message, loading: false })),
    );
  }, [load]);
  useEffect(reload, [reload]);
  return { ...state, reload };
}
