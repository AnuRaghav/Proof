import assert from "node:assert/strict";
import { test } from "node:test";
import { codeFor, parseCommand, samePhone, signatureFor, twiml, validSignature } from "../netlify/lib/sms.mts";

test("Twilio signatures: a real one passes, a changed text or address fails", () => {
  const params = { From: "+19146746417", Body: "YES 482", To: "+19145550100" };
  const sig = signatureFor("token123", "https://proof-forcaster.netlify.app/api/sms", params);
  assert.ok(validSignature("token123", sig, "https://proof-forcaster.netlify.app/api/sms", params));
  assert.ok(!validSignature("token123", sig, "https://proof-forcaster.netlify.app/api/sms", { ...params, Body: "YES 999" }));
  assert.ok(!validSignature("other", sig, "https://proof-forcaster.netlify.app/api/sms", params));
  assert.ok(!validSignature("token123", "short", "https://proof-forcaster.netlify.app/api/sms", params));
});

test("Twilio's documented example signature", () => {
  // From Twilio's "Webhooks security" docs.
  const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
  assert.equal(signatureFor("12345", "https://mycompany.com/myapp.php?foo=1&bar=2", params), "0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
});

test("commands", () => {
  assert.deepEqual(parseCommand("yes 482"), { kind: "approve", code: "482" });
  assert.deepEqual(parseCommand("Y"), { kind: "approve", code: undefined });
  assert.deepEqual(parseCommand("no 120 thanks"), { kind: "decline", code: "120" });
  assert.deepEqual(parseCommand("sent 007"), { kind: "sent", code: "007" });
  assert.equal(parseCommand("list").kind, "list");
  assert.equal(parseCommand("what is this").kind, "help");
});

test("codes are three stable digits; phones match across formats", () => {
  assert.match(codeFor("d-demo-breakfast"), /^\d{3}$/);
  assert.equal(codeFor("d-demo-breakfast"), codeFor("d-demo-breakfast"));
  assert.ok(samePhone("+1 (914) 674-6417", "9146746417"));
  assert.ok(!samePhone("+19146746417", "+19146746418"));
  assert.ok(!samePhone("", ""));
});

test("TwiML escapes the reply", () => {
  assert.equal(twiml("a < b & c"), '<?xml version="1.0" encoding="UTF-8"?><Response><Message>a &lt; b &amp; c</Message></Response>');
});

test("buyer phones are normalized for Twilio", async () => {
  const { normalizePhone } = await import("../netlify/lib/sms.mts");
  assert.equal(normalizePhone("(914) 674-6417"), "+19146746417");
  assert.equal(normalizePhone("1 914 674 6417"), "+19146746417");
  assert.equal(normalizePhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(normalizePhone("674-6417"), null);
});
