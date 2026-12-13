// Track A owns this file. Screenshots of the posts behind requests, taken with String.
import type { Config } from "@netlify/functions";
import { captureShot } from "../lib/string.mts";
import { getItem, getShot, putItem, putShot } from "../lib/store.mts";

// GET  /api/shot?request=…  the saved screenshot.
// POST /api/shot?request=…  screenshot the request's post now and save it (the search run calls captureShot too).
export default async (req: Request) => {
  const requestId = new URL(req.url).searchParams.get("request");
  if (!requestId) return Response.json({ error: "Say which request: ?request=" }, { status: 400 });

  if (req.method === "GET") {
    const shot = await getShot(requestId);
    if (!shot) return Response.json({ error: "No screenshot for this request." }, { status: 404 });
    return new Response(shot.data, { headers: { "Content-Type": shot.contentType, "Cache-Control": "private, max-age=3600" } });
  }

  const request = await getItem("requests", requestId);
  if (!request) return Response.json({ error: "No request with that id." }, { status: 404 });
  if (request.sandbox) return Response.json({ error: "Sandbox posts have no real page to screenshot." }, { status: 422 });
  const shot = await captureShot(request.url).catch((e: Error) => ({ blocked: e.message }));
  if ("blocked" in shot) return Response.json({ error: `Couldn't screenshot the post: ${shot.blocked}.` }, { status: 422 });
  await putShot(requestId, shot.bytes, shot.contentType);
  const screenshotUrl = `/api/shot?request=${encodeURIComponent(requestId)}&v=${Date.now()}`;
  await putItem("requests", { ...request, screenshotUrl });
  return Response.json({ screenshotUrl });
};

export const config: Config = { path: "/api/shot", method: ["GET", "POST"] };
