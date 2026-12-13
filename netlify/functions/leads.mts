// Leads (docs/feature-leads.md). The owner's leads and their decisions on the offer emails.
// "approve" readies the email, and when it has an address Whop emails the organiser an invoice for the suggested
// order (the owner's approval is the go-ahead); the owner sends the email itself from their own email, then "sent".
import type { Config } from "@netlify/functions";
import { z } from "zod";
import { addLeadFromLink, ensureLeadSeed, lastLeadRun, matchLeads } from "../lib/lead-run.mts";
import { ownedBusiness } from "../lib/auth.mts";
import type { Lead, LeadDecision, LeadEmail, LeadsResponse } from "../lib/model.mts";
import { ensureSeed } from "../lib/seed.mts";
import { getItem, listItems, putItem } from "../lib/store.mts";
import { isSandbox } from "../lib/string.mts";
import { invoiceLead } from "../lib/whop.mts";
import { withPayLink } from "../lib/leads.mts";

const businessId = z.string().min(1);
const leadId = z.string().min(1);
const DecisionSchema = z.union([
  z.object({ action: z.literal("search") }),
  z.object({ action: z.literal("add"), businessId, url: z.string().trim().url("Paste the event's full link, starting with https://").refine((u) => /^https?:\/\//.test(u), "Use an http or https link") }),
  z.object({ action: z.enum(["approve", "decline", "sent", "link"]), businessId, leadId }),
  z.object({ action: z.literal("radius"), businessId, miles: z.number().int().min(1, "At least 1 mi").max(100, "At most 100 mi") }),
  z.object({ action: z.literal("edit"), businessId, leadId, subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000), to: z.string().trim().email("That email address doesn't look right").optional().or(z.literal("")) }),
]) satisfies z.ZodType<LeadDecision>;

const siteOf = (req: Request) => process.env.URL ?? new URL(req.url).origin;
const ORDER: Record<LeadEmail["status"], number> = { drafted: 0, approved: 1, sent: 2, declined: 3 };

async function view(businessId: string): Promise<LeadsResponse> {
  const leads = (await listItems("leads"))
    .filter((l) => l.status === "matched" || l.matches.some((m) => m.businessId === businessId && m.email && m.email.status !== "drafted"))
    .flatMap((l) => {
      const match = l.matches.find((m) => m.businessId === businessId);
      if (!match) return [];
      const { matches, ...lead } = l;
      return [{ lead, match }];
    })
    // Waiting on the owner first, soonest event first.
    .sort((a, b) => ORDER[a.match.email?.status ?? "drafted"] - ORDER[b.match.email?.status ?? "drafted"] || (a.lead.startsAt ?? "9").localeCompare(b.lead.startsAt ?? "9"));
  return { leads, lastRun: await lastLeadRun(), sandbox: isSandbox() || leads.some((l) => l.lead.sandbox) };
}

// GET  /api/leads?business=…        → LeadsResponse (drafts emails for any lead not matched yet)
// POST /api/leads  body: LeadDecision
//   search:  start a lead search now (202)         add: read a pasted event link and draft its email
//   approve: drafted → approved                    edit: new subject, body or address for a draft
//   decline: drafted or approved → declined        sent: approved → sent, after the owner sends it
//   link:    an approved email from before invoices gets its order link (the invoice), on the owner's tap
export default async (req: Request) => {
  await ensureSeed();
  const site = siteOf(req);
  if (await ensureLeadSeed()) await matchLeads(site);

  if (req.method === "GET") {
    const owned = await ownedBusiness(req, new URL(req.url).searchParams.get("business"));
    if (owned instanceof Response) return owned;
    if ((await listItems("leads")).some((l) => l.status === "found" && !l.matches.length)) await matchLeads(site);
    return Response.json(await view(owned.id));
  }

  const parsed = DecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });
  const d = parsed.data;

  if (d.action === "search") {
    // One search at a time, or two would read the same pages. A run older than 20 minutes has died.
    const last = await lastLeadRun();
    if (last?.running && Date.now() - Date.parse(last.at) < 20 * 60_000) return Response.json({ error: "A search is already running: watch it below." }, { status: 409 });
    // Netlify answers a background call with 202 at once; local dev runs it inline, so don't wait past 3s.
    const started = fetch(`${site}/.netlify/functions/leads-background`, { method: "POST", body: "{}" }).catch((e: Error) => e);
    const res = await Promise.race([started, new Promise<"running">((r) => setTimeout(() => r("running"), 3_000))]);
    if (res instanceof Error || (res !== "running" && !res.ok)) return Response.json({ error: "Couldn't start a search. Try again in a moment." }, { status: 502 });
    return Response.json({ started: true }, { status: 202 });
  }

  const business = await ownedBusiness(req, d.businessId);
  if (business instanceof Response) return business;

  if (d.action === "radius") {
    // How far away found events may be: re-match so leads appear or drop out at once.
    await putItem("businesses", { ...business, leadRadiusMiles: d.miles });
    await matchLeads(site);
    return Response.json(await view(business.id));
  }

  if (d.action === "add") {
    try {
      await addLeadFromLink(d.url, business.id, site);
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 422 });
    }
    return Response.json(await view(business.id));
  }

  const lead = await getItem("leads", d.leadId);
  const match = lead?.matches.find((m) => m.businessId === business.id);
  if (!lead || !match?.email) return Response.json({ error: "No such lead for this business" }, { status: 404 });
  const email = match.email;
  const refuse = (why: string) => Response.json({ error: why }, { status: 409 });
  const now = new Date().toISOString();
  let next: LeadEmail;
  if (d.action === "edit") {
    if (email.status !== "drafted") return refuse("Only a draft can be edited");
    const { to: _old, ...rest } = email;
    next = { ...rest, subject: d.subject, body: d.body, ...(d.to ? { to: d.to } : {}) };
  } else if (d.action === "approve" || d.action === "link") {
    if (d.action === "approve" && email.status !== "drafted") return refuse(`This email is already ${email.status}`);
    // Repeating it is safe: the invoice ids come from the lead, so Whop doesn't make a second one.
    if (d.action === "link" && (email.status !== "approved" || !email.to)) return refuse("Only an approved email with an address can get an order link");
    next = d.action === "approve" ? { ...email, status: "approved", decidedAt: now } : email;
    if (email.to) {
      try {
        const { draftId, payUrl, invoiced } = await invoiceLead(business, lead, email, site);
        next = { ...next, draftId, payUrl, body: withPayLink(email.body, payUrl, invoiced) };
      } catch (e) {
        console.error("leads: invoice failed", e);
        return Response.json({ error: `Couldn't send the Whop invoice: ${(e as Error).message}` }, { status: 502 });
      }
    }
  } else if (d.action === "decline") {
    if (email.status === "sent" || email.status === "declined") return refuse(`This email is already ${email.status}`);
    next = { ...email, status: "declined", decidedAt: now };
  } else {
    if (email.status !== "approved") return refuse("Approve the email before marking it sent");
    next = { ...email, status: "sent", sentAt: now };
  }
  const updated: Lead = { ...lead, matches: lead.matches.map((m) => (m.businessId === business.id ? { ...m, email: next } : m)) };
  await putItem("leads", updated);
  return Response.json(await view(business.id));
};

export const config: Config = { path: "/api/leads", method: ["GET", "POST"] };
