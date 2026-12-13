// Text approvals over Twilio, a backup for owners away from the app. The owner texts from the phone saved in
// Setup; Proof only answers that number. Each waiting draft has a three-digit code: "YES 482" approves it.
// Receiving needs TWILIO_AUTH_TOKEN; texting the owner first also needs TWILIO_ACCOUNT_SID and TWILIO_FROM.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Business, CateringRequest } from "./model.mts";

export const canReceive = () => Boolean(process.env.TWILIO_AUTH_TOKEN);
export const canSend = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);

/**
 * Twilio signs each webhook: base64 HMAC-SHA1, keyed with the auth token, of the full URL followed by every
 * POST parameter's name and value, sorted by name. A text that fails this didn't come from Twilio.
 */
export function signatureFor(token: string, url: string, params: Record<string, string>): string {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return createHmac("sha1", token).update(data, "utf8").digest("base64");
}

export function validSignature(token: string, signature: string, url: string, params: Record<string, string>): boolean {
  const want = Buffer.from(signatureFor(token, url, params));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The short code for a draft in texts: stable, three digits. */
// Every saved draft has an id (the checkout link needs one); the type just allows it to be missing.
export const codeFor = (draftId: string | undefined) => String(parseInt(createHash("sha256").update(draftId ?? "").digest("hex").slice(0, 8), 16) % 1000).padStart(3, "0");

const digits = (s: string) => s.replace(/\D/g, "");

/** A phone as Twilio wants it (+15551234567), or null. Ten digits are taken as a US number. */
export function normalizePhone(raw: string): string | null {
  const d = digits(raw);
  if (raw.trim().startsWith("+") && d.length >= 8 && d.length <= 15) return `+${d}`;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return null;
}
/** Same phone, ignoring formatting and a leading country code. */
export const samePhone = (a: string, b: string) => digits(a).length >= 10 && digits(a).slice(-10) === digits(b).slice(-10);

export type Command = { kind: "approve" | "decline" | "sent" | "list" | "help"; code?: string };

export function parseCommand(body: string): Command {
  const words = body.trim().toUpperCase().split(/\s+/);
  const code = words.find((w) => /^\d{3}$/.test(w));
  const first = words[0] ?? "";
  if (["YES", "Y", "OK", "APPROVE"].includes(first)) return { kind: "approve", code };
  if (["NO", "N", "DECLINE"].includes(first)) return { kind: "decline", code };
  if (["SENT", "POSTED", "DONE"].includes(first)) return { kind: "sent", code };
  if (["LIST", "?", "WAITING", "L"].includes(first)) return { kind: "list" };
  return { kind: "help" };
}

export const HELP = 'Proof texts: LIST shows replies waiting. YES 123 approves one, NO 123 declines it, SENT 123 once you\'ve posted it. Codes come with each alert.';

/** One line about a waiting request, for alerts and LIST. */
export function describe(request: Pick<CateringRequest, "text" | "wants">, totalCents: number, code: string): string {
  const what = request.wants.food ?? "catering";
  const people = request.wants.headcount ? ` for ${request.wants.headcount}` : "";
  const quote = request.text.length > 90 ? `${request.text.slice(0, 87)}…` : request.text;
  return `[${code}] ${what}${people}, $${(totalCents / 100).toFixed(0)}: "${quote}"`;
}

export async function sendText(to: string, body: string): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: body.slice(0, 1500) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Twilio answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** A TwiML answer to the owner's text. */
export const twiml = (text: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</Message></Response>`;

/** The business whose owner phone sent this text. */
export const businessForPhone = (businesses: Business[], from: string) => businesses.find((b) => b.ownerPhone && samePhone(b.ownerPhone, from));
