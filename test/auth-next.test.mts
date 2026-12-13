import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext } from "../netlify/lib/auth.mts";

test("after signing in, only app pages on this site are allowed", () => {
  assert.equal(safeNext("#/me"), "#/me");
  assert.equal(safeNext("#/o/d-demo-breakfast?k=abc"), "#/o/d-demo-breakfast?k=abc");
  assert.equal(safeNext("https://evil.example/#/me"), "#/");
  assert.equal(safeNext("//evil.example"), "#/");
  assert.equal(safeNext("#/x<script>"), "#/");
  assert.equal(safeNext(null), "#/");
});
