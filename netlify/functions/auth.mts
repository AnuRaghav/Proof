// Sign in with Whop for business owners. See netlify/lib/auth.mts.
// Set up: create an OAuth app in Whop's developer dashboard with the redirect URI https://<site>/api/auth/callback,
// then set WHOP_CLIENT_ID (app_…), WHOP_CLIENT_SECRET and SESSION_SECRET. Without WHOP_CLIENT_ID it's off.
import type { Config } from "@netlify/functions";
import { authEnabled, finishSignIn, session, signOut, startSignIn } from "../lib/auth.mts";

// GET  /api/auth            → Session: whether sign-in is on, and who is signed in
// GET  /api/auth/login      → redirect to Whop
// GET  /api/auth/callback   ← Whop sends the owner back here; sets the session, then back to the app
// POST /api/auth/logout     → clears the session
export default async (req: Request) => {
  const step = new URL(req.url).pathname.replace(/^\/api\/auth\/?/, "");
  if (step === "" && req.method === "GET") return Response.json(session(req));
  if (step === "logout" && req.method === "POST") return signOut(req);
  if (!authEnabled()) return Response.json({ error: "Sign in with Whop isn't set up on this site." }, { status: 404 });
  if (step === "login") return startSignIn(req);
  if (step === "callback") return finishSignIn(req);
  return Response.json({ error: "Not found" }, { status: 404 });
};

export const config: Config = { path: ["/api/auth", "/api/auth/login", "/api/auth/callback", "/api/auth/logout"], method: ["GET", "POST"] };
