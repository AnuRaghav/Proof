# Proof

Proof connects food businesses with people who want catering. String agents search the internet, including social media posts and stories, for people asking for catering, match each request to a business that can fill it, and draft a reply for the owner to approve. See `PROJECT.md` for the direction and architecture, and `design/brief-catering-requests.md` for the screens.

The app is being rebuilt for this direction. The Phase 0 foundation is in: storage, sandbox data, a stub for every function and a basic version of every page. See `docs/handoff/phase-0.md`. The earlier bake-forecast features were removed and stay in git history (commit 12928ca and before): nightly signals through String, the forecast, the sandbox register and the Twilio text reply.

## Run

    pnpm install
    pnpm dev
    pnpm test
    pnpm typecheck
    pnpm build

## Install on a phone

Open https://proof-forcaster.netlify.app, then Share → Add to Home Screen (iPhone) or ⋮ → Add to Home screen (Android). It opens full-screen with its own icon.
