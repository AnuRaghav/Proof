// The owner's decision on a draft, shared by the app (/api/decide) and text approvals (/api/sms).
// Nothing reaches a buyer without "approve".
import type { Business, CateringRequest, Decision } from "./model.mts";
import { putItem } from "./store.mts";
import { createCheckout } from "./whop.mts";

export type Decided = { ok: true; request: CateringRequest } | { ok: false; status: number; error: string };

/**
 * approve: drafted → approved, creates the checkout link (whop.mts)
 * edit:    changes the message of a draft not yet approved
 * decline: drafted → declined
 * sent:    approved → sent, once the owner has posted the reply themselves
 */
export async function decide(
  request: CateringRequest,
  business: Business,
  action: Decision["action"],
  opts: { message?: string; by?: "app" | "text" | "autopilot" } = {},
): Promise<Decided> {
  const draft = request.matches.find((m) => m.businessId === business.id)?.draft;
  if (!draft) return { ok: false, status: 404, error: "No draft for that request and business" };
  const refuse = (error: string): Decided => ({ ok: false, status: 409, error });
  const now = new Date().toISOString();

  if (action === "edit") {
    if (draft.status !== "drafted") return refuse("Only a draft that isn't approved yet can be edited");
    if (!opts.message) return { ok: false, status: 400, error: "An edit needs the new message" };
    draft.message = opts.message;
  } else if (action === "approve") {
    if (draft.status !== "drafted") return refuse(`This draft is already ${draft.status}`);
    if (request.status === "expired") return refuse("This request has expired: the event or the story has gone");
    draft.paymentUrl = (await createCheckout(draft, business)).url;
    Object.assign(draft, { status: "approved", approvedBy: opts.by ?? "app", decidedAt: now });
  } else if (action === "decline") {
    if (draft.status !== "drafted") return refuse(`This draft is already ${draft.status}`);
    Object.assign(draft, { status: "declined", decidedAt: now });
  } else {
    if (draft.status !== "approved") return refuse("Only an approved draft can be marked sent");
    draft.status = "sent";
  }
  return { ok: true, request: await putItem("requests", request) };
}
