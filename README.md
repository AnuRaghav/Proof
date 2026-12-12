# Proof

Proof sells a bakery's spare capacity in side markets automatically, starting with short-notice catering, so the shop earns extra revenue without anyone looking after it. See `PROJECT.md` for the direction and `design/brief-side-markets.md` for the screens.

The app is being rebuilt for this direction. Right now it is only the shell: navigation (Tonight, Requests, Catering menu, Channels, Earnings, Setup), light and dark themes, and an empty page per route. The earlier bake-forecast features were removed and stay in git history (commit 12928ca and before): nightly signals through String, the forecast, the sandbox register and the Twilio text reply.

## Run

    pnpm install
    pnpm dev
    pnpm typecheck
    pnpm build

## Install on a phone

Open https://proof-forcaster.netlify.app, then Share → Add to Home Screen (iPhone) or ⋮ → Add to Home screen (Android). It opens full-screen with its own icon.
