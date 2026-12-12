import assert from "node:assert/strict";
import { test } from "node:test";
import twilio from "twilio";
import sms from "../netlify/functions/sms.mts";
import { isFresh } from "../netlify/lib/sheet.mts";

const url = "https://proof.test/api/sms";
const params = { Body: "tomorrow?", From: "+12125550100" };
const post = (signature: string) =>
  sms(new Request(url, {
    method: "POST",
    headers: { "x-twilio-signature": signature },
    body: new URLSearchParams(params),
  }));

test("rejects texts not signed by Twilio", async () => {
  process.env.TWILIO_AUTH_TOKEN = "test-token";
  assert.equal((await post("forged")).status, 403);
  assert.equal((await post("")).status, 403);
});

test("accepts a valid signature", async () => {
  process.env.TWILIO_AUTH_TOKEN = "test-token";
  // Getting past the check reaches Blobs, which is not configured under node --test.
  await assert.rejects(post(twilio.getExpectedTwilioSignature("test-token", url, params)), {
    name: "MissingBlobsEnvironmentError",
  });
});

test("a sheet expires after its New York date", () => {
  const sheet = { date: "2026-12-13", lines: [] };
  assert.equal(isFresh(sheet, new Date("2026-12-14T04:59:00Z")), true);
  assert.equal(isFresh(sheet, new Date("2026-12-14T05:01:00Z")), false);
});
