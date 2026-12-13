// Track B owns this file. Text approvals: the owner texts the Proof number to list, approve or decline
// waiting replies (lib/sms.mts). Twilio's incoming-message webhook points here.
import type { Config } from "@netlify/functions";
import { decide } from "../lib/decisions.mts";
import type { CateringRequest } from "../lib/model.mts";
import { buyerLink } from "../lib/buyer-texts.mts";
import { HELP, businessForPhone, canReceive, codeFor, describe, parseCommand, samePhone, twiml, validSignature } from "../lib/sms.mts";
import { listItems } from "../lib/store.mts";

const answer = (text: string) => new Response(twiml(text), { headers: { "Content-Type": "text/xml" } });

// POST /api/sms  (form-encoded, from Twilio)
export default async (req: Request) => {
  if (!canReceive()) return new Response("Text approval isn't set up (no TWILIO_AUTH_TOKEN)", { status: 503 });
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  const signature = req.headers.get("x-twilio-signature") ?? "";
  // Twilio signs the public address it called; behind Netlify's proxy that can differ from req.url.
  const urls = [req.url, process.env.URL && `${process.env.URL}/api/sms`].filter(Boolean) as string[];
  if (!urls.some((u) => validSignature(process.env.TWILIO_AUTH_TOKEN!, signature, u, params))) return new Response("Invalid signature", { status: 403 });

  const businesses = await listItems("businesses");
  const business = businessForPhone(businesses, params.From ?? "");
  if (!business) {
    // A buyer answering an order text: point them at their order's chat, where the shop reads replies.
    const order = (await listItems("orders"))
      .filter((o) => o.buyerPhone && samePhone(o.buyerPhone, params.From ?? ""))
      .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""))[0];
    const link = order && (await buyerLink(order));
    if (order && link) {
      const shop = businesses.find((b) => b.id === order.businessId)?.name ?? "the shop";
      return answer(`This number only sends order updates. To message ${shop}, use your order page: ${link}`);
    }
    return answer("This number isn't set up for Proof. Add your phone in Proof's Setup to approve replies by text.");
  }

  const waiting: CateringRequest[] = [];
  const approved: CateringRequest[] = [];
  for (const r of await listItems("requests")) {
    const d = r.matches.find((m) => m.businessId === business.id)?.draft;
    if (d?.status === "drafted" && r.status !== "expired") waiting.push(r);
    if (d?.status === "approved") approved.push(r);
  }
  const draftOf = (r: CateringRequest) => r.matches.find((m) => m.businessId === business.id)!.draft!;
  const cmd = parseCommand(params.Body ?? "");

  if (cmd.kind === "help") return answer(HELP);
  if (cmd.kind === "list") {
    if (waiting.length === 0) return answer("Nothing waiting. Proof will text you when a new request comes in.");
    const lines = waiting.slice(0, 5).map((r) => describe(r, draftOf(r).totalCents, codeFor(draftOf(r).id)));
    return answer(`${waiting.length} waiting:\n${lines.join("\n")}${waiting.length > 5 ? "\nMore in the app." : ""}\nReply YES or NO with the code.`);
  }

  // Pick the request: by code, or the only one waiting when no code is given.
  const pool = cmd.kind === "sent" ? approved : waiting;
  const found = cmd.code ? pool.filter((r) => codeFor(draftOf(r).id) === cmd.code) : pool.length === 1 ? pool : [];
  if (found.length !== 1) {
    if (!cmd.code && pool.length > 1) return answer(`${pool.length} are waiting: add the code, e.g. "${cmd.kind === "approve" ? "YES" : cmd.kind === "decline" ? "NO" : "SENT"} ${codeFor(draftOf(pool[0]).id)}". Text LIST to see them.`);
    return answer(found.length > 1 ? "Two replies share that code. Use the app for this one." : "No waiting reply has that code. Text LIST to see them.");
  }
  const request = found[0];
  const done = await decide(request, business, cmd.kind === "approve" ? "approve" : cmd.kind === "decline" ? "decline" : "sent", { by: "text" });
  if (!done.ok) return answer(`Couldn't do that: ${done.error}.`);
  const draft = draftOf(done.request);

  if (cmd.kind === "decline") return answer("Declined. Nothing was sent.");
  if (cmd.kind === "sent") return answer("Marked as posted. You'll see the order in Proof when they pay.");
  // Replies to strangers are posted by the owner: send the text to paste and where to paste it.
  const link = draft.paymentUrl ? new URL(draft.paymentUrl, process.env.URL ?? new URL(req.url).origin).href : "";
  return answer(`Approved. Post this on their post, then text SENT ${codeFor(draft.id)}:\n\n${draft.message} ${link}\n\nTheir post: ${request.url}`);
};

export const config: Config = { path: "/api/sms", method: "POST" };
