import assert from "node:assert/strict";
import { test } from "node:test";
import { blockedReason } from "../netlify/lib/string.mts";

test("block pages are caught even when String says 200", () => {
  assert.match(blockedReason(200, "<h1>Prove your humanity</h1><p>reCAPTCHA</p>")!, /block page/);
  assert.match(blockedReason(200, "<b>This content isn't available right now</b>")!, /block page/);
  assert.match(blockedReason(404, "<p>whatever</p>")!, /404/);
});

test("a real post is not flagged", () => {
  assert.equal(blockedReason(200, "<p>Looking for catering for 30</p><p>Log in to see more replies.</p>"), null);
  assert.equal(blockedReason(200, "<script>var captcha=1</script><p>Need bagels for 30 at our office Friday, who caters?</p>"), null);
});
