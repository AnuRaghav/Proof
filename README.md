# Proof

Tomorrow's bake sheet for a small shop, on the web and by text.

- **Nightly job** (`netlify/functions/nightly.mts`): pulls signals through String and saves the sheet to Netlify Blobs. String's fetch API has no webhooks, so we call it.
- **Text webhook** (`POST /api/sms`): Twilio calls it when someone texts the shop number. It checks the signature and replies with the sheet.
- **App** (`src/`, React + Tailwind + shadcn/ui, built from `design/`): Tomorrow, Signals, History, Menu and Shop setup. Reads `GET /api/report`, `GET /api/history` and `GET|POST /api/shop`.
- **Sandbox register** (`netlify/lib/register.mts`): one demo Union Square bakery with stable made-up sales, connected from Shop setup. Real registers (Square, Toast, Clover) are not connected.
- **Forecast** (`netlify/lib/forecast.mts`): usual = median of the same weekday over four weeks, adjusted by each signal's starting estimate, capped at ±30%.

## Run

    pnpm install
    pnpm dev
    pnpm test
    pnpm typecheck

## Environment variables

Put them in `.env` locally and in the Netlify site settings when deployed.

| Name | Value |
| --- | --- |
| `STRING_API_KEY` | Key from portal.usestring.ai |
| `TWILIO_AUTH_TOKEN` | Auth token from the Twilio console |

The shop's location, station and hours are in `netlify/lib/shop.mts`. It is a demo shop at Union Square for now.

## Install on a phone

Open https://proof-forcaster.netlify.app, then Share → Add to Home Screen (iPhone) or ⋮ → Add to Home screen (Android). It opens full-screen with its own icon.

## Connect the phone

Deploy, then in Twilio set the number's incoming message webhook to `https://<site>/api/sms` with method POST.
The nightly job only runs on the published deploy. Use "Run now" on the Netlify Functions page to fill the first sheet.
