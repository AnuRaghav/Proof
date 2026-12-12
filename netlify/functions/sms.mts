import type { Config } from "@netlify/functions";
import twilio from "twilio";
import { currentSheet, sheetText } from "../lib/sheet.mts";

export default async (req: Request) => {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return new Response("TWILIO_AUTH_TOKEN is not set", { status: 500 });

  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  const signature = req.headers.get("x-twilio-signature") ?? "";
  if (!twilio.validateRequest(token, signature, req.url, params))
    return new Response("Invalid signature", { status: 403 });

  const reply = new twilio.twiml.MessagingResponse();
  reply.message(sheetText(await currentSheet()));
  return new Response(reply.toString(), { headers: { "Content-Type": "text/xml" } });
};

export const config: Config = { path: "/api/sms", method: "POST" };
