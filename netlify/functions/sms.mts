// Track B owns this file. Backup approval by text: "YES" approves the latest draft.
import type { Config } from "@netlify/functions";

// POST /api/sms (Twilio's incoming-message webhook)
// To build (Track B): add the twilio package, check the X-Twilio-Signature (see
// `git show 12928ca:netlify/functions/sms.mts`), then approve the owner's latest draft on "YES".
// Only active when TWILIO_AUTH_TOKEN is set.
export default async () => {
  if (!process.env.TWILIO_AUTH_TOKEN) return new Response("Text approval isn't set up", { status: 503 });
  console.log("sms: text approval not built yet");
  return new Response("not built yet", { status: 501 });
};

export const config: Config = { path: "/api/sms", method: "POST" };
