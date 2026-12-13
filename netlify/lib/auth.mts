// Sign in with Whop for business owners (OAuth 2.1 + PKCE + OpenID Connect, docs.whop.com/developer/guides/oauth).
// Off until WHOP_CLIENT_ID is set: then the app stays open as it was, so the sandbox demo keeps working.
// Once on, a real business is only shown to the Whop users in its ownerWhopUserIds: the person who created it
// while signed in, and anyone on its Whop account's team (checked against Whop when they sign in).
// Sandbox businesses stay open to everyone, since they are made-up demo data.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Business, Session } from "./model.mts";
import { getItem, listItems, putItem } from "./store.mts";
import { isSandbox, whopApi } from "./whop.mts";

export const authEnabled = () => Boolean(process.env.WHOP_CLIENT_ID);

const oauthBase = () => process.env.WHOP_OAUTH_BASE ?? "https://api.whop.com";
const SESSION_COOKIE = "proof_session";
const OAUTH_COOKIE = "proof_oauth";
const SESSION_DAYS = 30;

export type SessionUser = NonNullable<Session["user"]>;

function secret(): string {
  const s = process.env.SESSION_SECRET ?? process.env.WHOP_CLIENT_SECRET;
  if (!s) throw new Error("Set SESSION_SECRET (or WHOP_CLIENT_SECRET) to sign sessions");
  return s;
}

const b64url = (buf: Buffer) => buf.toString("base64url");

/** `<payload>.<hmac>`: the server can trust what it signed, and nothing else. */
export function signValue(value: object, key = secret()): string {
  const payload = b64url(Buffer.from(JSON.stringify(value)));
  return `${payload}.${b64url(createHmac("sha256", key).update(payload).digest())}`;
}

/** The signed value, or null if it was changed, signed with another key, or past its `exp` (ms). */
export function readSigned<T extends { exp: number }>(token: string | undefined, key = secret(), now = Date.now()): T | null {
  if (!token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const want = Buffer.from(b64url(createHmac("sha256", key).update(payload).digest()));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString()) as T;
    return typeof value.exp === "number" && value.exp > now ? value : null;
  } catch {
    return null;
  }
}

function cookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

const setCookie = (req: Request, name: string, value: string, maxAgeSeconds: number) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;

/** The signed-in Whop user, or null (always null while sign-in is off). */
export function sessionUser(req: Request): SessionUser | null {
  if (!authEnabled()) return null;
  return readSigned<SessionUser & { exp: number }>(cookie(req, SESSION_COOKIE)) ?? null;
}

export function session(req: Request): Session {
  const user = sessionUser(req);
  return { enabled: authEnabled(), ...(user && { user: { id: user.id, name: user.name, username: user.username } }) };
}

/** Whether this person may see and run the business in Proof. */
export function canManage(user: SessionUser | null, business: Pick<Business, "sandbox" | "ownerWhopUserIds">): boolean {
  if (!authEnabled() || business.sandbox) return true;
  return Boolean(user && business.ownerWhopUserIds?.includes(user.id));
}

/**
 * Loads a business for an owner request. Returns the business, or the Response to send instead:
 * 404 when there's no such business, 401 when sign-in is needed, 403 when it's someone else's.
 */
export async function ownedBusiness(req: Request, businessId: string | null | undefined): Promise<Business | Response> {
  const business = businessId ? await getItem("businesses", businessId) : null;
  if (!business) return Response.json({ error: "No such business" }, { status: 404 });
  if (canManage(sessionUser(req), business)) return business;
  const user = sessionUser(req);
  return user
    ? Response.json({ error: "This business belongs to another Whop account." }, { status: 403 })
    : Response.json({ error: "Sign in with Whop to see this business." }, { status: 401 });
}

/** True when the Whop user is on the Whop account's team (any role). Needs company:authorized_user:read on the API key. */
export async function isTeamMember(accountId: string, userId: string): Promise<boolean> {
  if (isSandbox()) return false;
  const list = await whopApi<{ data: unknown[] }>(`/authorized_users?account_id=${encodeURIComponent(accountId)}&user_id=${encodeURIComponent(userId)}&first=1`);
  return list.data.length > 0;
}

// ---- The OAuth flow (server side, so the client secret and tokens never reach the browser) ----

const redirectUri = (req: Request) => `${new URL(req.url).origin}/api/auth/callback`;

/** Where to land after signing in: an app page (#/…) on this site, never another site. */
export const safeNext = (next: string | null) => (next && /^#\/[\w\-/?=&%.]*$/.test(next) ? next : "#/");

/** GET /api/auth/login?next=#/me : off to Whop's sign-in and consent page, with PKCE. */
export function startSignIn(req: Request): Response {
  const verifier = b64url(randomBytes(32));
  const state = b64url(randomBytes(16));
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.WHOP_CLIENT_ID!,
    redirect_uri: redirectUri(req),
    scope: "openid profile email",
    state,
    nonce: b64url(randomBytes(16)),
    code_challenge: b64url(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
  });
  const pending = signValue({ verifier, state, next: safeNext(new URL(req.url).searchParams.get("next")), exp: Date.now() + 10 * 60_000 });
  return new Response(null, {
    status: 302,
    headers: { Location: `${oauthBase()}/oauth/authorize?${params}`, "Set-Cookie": setCookie(req, OAUTH_COOKIE, pending, 600) },
  });
}

/** GET /api/auth/callback: swaps the code for tokens, reads who it is, links their businesses, sets the session. */
export async function finishSignIn(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const back = (problem?: string, next = "#/") =>
    new Response(null, {
      status: 302,
      headers: [
        ["Location", `${url.origin}/${next}${problem ? `${next.includes("?") ? "&" : "?"}signin=${encodeURIComponent(problem)}` : ""}`],
        ["Set-Cookie", setCookie(req, OAUTH_COOKIE, "", 0)],
      ],
    });
  if (url.searchParams.get("error")) return back(url.searchParams.get("error_description") ?? "Whop sign-in was cancelled.");
  const pending = readSigned<{ verifier: string; state: string; next?: string; exp: number }>(cookie(req, OAUTH_COOKIE));
  if (!pending || pending.state !== url.searchParams.get("state")) return back("The sign-in took too long or came from another tab. Try again.");

  const tokenRes = await fetch(`${oauthBase()}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code: url.searchParams.get("code"),
      redirect_uri: redirectUri(req),
      client_id: process.env.WHOP_CLIENT_ID,
      code_verifier: pending.verifier,
      ...(process.env.WHOP_CLIENT_SECRET && { client_secret: process.env.WHOP_CLIENT_SECRET }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const tokens = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
  if (!tokenRes.ok || !tokens?.access_token) {
    console.error("auth: token exchange failed", tokenRes.status, tokens);
    return back("Whop didn't accept the sign-in. Try again.");
  }
  const infoRes = await fetch(`${oauthBase()}/oauth/userinfo`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(15_000) });
  const info = (await infoRes.json().catch(() => null)) as { sub?: string; name?: string; preferred_username?: string } | null;
  if (!infoRes.ok || !info?.sub) return back("Whop didn't say who you are. Try again.");

  const user: SessionUser = { id: info.sub, ...(info.name && { name: info.name }), ...(info.preferred_username && { username: info.preferred_username }) };
  await linkBusinesses(user.id).catch((e) => console.error("auth: couldn't check Whop teams", e));
  const res = back(undefined, safeNext(pending.next ?? null));
  res.headers.append("Set-Cookie", setCookie(req, SESSION_COOKIE, signValue({ ...user, exp: Date.now() + SESSION_DAYS * 86_400_000 }), SESSION_DAYS * 86_400));
  return res;
}

export function signOut(req: Request): Response {
  return Response.json({ enabled: authEnabled() } satisfies Session, { headers: { "Set-Cookie": setCookie(req, SESSION_COOKIE, "", 0) } });
}

/** Adds the user to every real business whose Whop account they're on the team of. */
async function linkBusinesses(userId: string) {
  for (const business of await listItems("businesses")) {
    if (business.sandbox || !business.whopCompanyId || business.ownerWhopUserIds?.includes(userId)) continue;
    if (await isTeamMember(business.whopCompanyId, userId)) await putItem("businesses", { ...business, ownerWhopUserIds: [...(business.ownerWhopUserIds ?? []), userId] });
  }
}
