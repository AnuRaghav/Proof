# Proof

Project notes for Claude Code.

## Overview

Proof connects food businesses with people who want catering. String agents find catering requests in public posts and stories, Proof matches them to businesses and drafts replies, the owner approves, and the buyer pays through Whop. Read `PROJECT.md` (direction and architecture) before changing the product.

## Commands

- `pnpm dev`: run the app
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

## Conventions

- Stack: String (agents), Netlify (hosting, functions, Blobs), Whop (payments). Twilio is a backup for text approvals.
- The data model lives in `netlify/lib/model.mts`; it is types only and shared with the browser, so it must not import server-only code.
- Matching rules live in code; String agents search, read and write.
- Nothing is sent to a buyer without the owner's approval: either per item, or the standing approval of Autopilot, which only does the jobs the owner switched on, within their order limit (`netlify/lib/autopilot.mts`). Demo data is always labelled sandbox.
