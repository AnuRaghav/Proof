# Proof design

Screens and design system for Proof. Everything here is reference for building the app. Nothing in this folder is part of the Vite build.

Design canvas (live, editable): https://claude.ai/artifact/MfRGmwewp3npuiMYSWUp7Q

## Folders

| Folder | What's in it |
|---|---|
| `screens/` | Each screen as a standalone HTML file. Open in a browser to see it exactly as designed. |
| `design-system/` | `tokens.css` (CSS variables and shared classes), `tokens.json` (same values as data), `fonts/Facultad-Regular.otf`. |
| `logo/` | The rising-dough logo: animated SVGs, CSS animations, a React component, the app icon and `preview.html`. See `logo/README.md`. |

## Screens

The current screens are described in `brief-catering-requests.md` (Requests, Orders, Catering menu, Sources, Earnings, Setup, public order page). They haven't been drawn yet.

The HTML files in `screens/` are from the **earlier version** of Proof (a nightly bake forecast). They are kept for the visual style only; their content no longer matches the product.

| File | Screen (earlier version) |
|---|---|
| `screens/phone-tonight-bakery.html` | Phone home: tomorrow's forecast, why, bake sheet |
| `screens/phone-tonight-boba.html` | Same screen for a boba shop |
| `screens/phone-setup-1-shop-type.html` | Setup step 1: what kind of shop (still relevant) |
| `screens/phone-setup-2-register.html` | Setup step 2: connect the register |
| `screens/web-bake-sheet.html` | Web dashboard: stats, charts, bake sheet table, signals |
| `screens/web-setup.html` | Web setup checklist |
| `screens/logo.html` | Logo sheet (still relevant) |

All numbers in the screens are sample data.

## Rules

**The app now uses Brownstone Night (dark).** Owners check Proof on their phone between service, often in a dim kitchen, so the built app defaults to an espresso night background. The screens in this folder still show the original light version. The live tokens are in `src/index.css`:
- Page `#17100C` with a faint grain; panels are solid `#221711` with a hairline border. No glows, gradients or blur.
- Text and sales lines: steamed milk `#F1E6D4`; muted text `#BBA88F`.
- Bake more: mustard, text `#F2C46D`. Bake less, forecast and done: green lightened to `#4FA383`, text `#7CCBA9`.
- Primary buttons and the active tab are steamed milk with espresso text.
- The logo uses light dough and a steamed-milk pan.

**Light mode: Flour & Awning.** It follows the phone's light or dark setting, and the moon/sun button in the sidebar or phone header overrides it (saved per device). Same token names, other values (`:root[data-theme="light"]` in `src/index.css`):
- Page flour white `#F4F4F1` with white cards and hairline borders.
- Text roast brown `#1E1712`, muted `#6A5D51`.
- Awning green at full strength `#1F5C4A` for forecast, bake less and done; text `#17493B`.
- Mustard stays the bake-more fill; its text is `#7A5200`.
- Primary buttons and the current tab are roast brown with white text. The logo uses mustard dough and an espresso pan.

The light-version rules below still describe the comps.


**Color: Brownstone Morning**
- Espresso `#2A1A12`: text, pan, primary buttons, actual sales in charts.
- Mustard `#E0A526`: the dough, "bake more", highlights. Use `#7A5200` for mustard-colored text.
- Awning green `#1F5C4A`: the forecast, "bake less", done. Use `#17493B` for green text.
- Steamed milk `#F1E6D4`: page background. Cream `#E6D6BE`: secondary surfaces.
- Brick `#B23A2B`: app icon only. Keep it out of the app UI.

**Type**
- Facultad (regular only): headlines, big numbers, the wordmark.
- DM Sans: body, buttons, row labels.
- DM Mono: small uppercase labels (10.5px, 0.08em tracking) and every number, so columns line up.

**Layout**
- Tight and tool-like: 14px phone margins, 20px web padding, 12px between panels, 38–40px rows.
- Panels are frosted glass (`.glass`) over soft mustard and green blurred shapes. Primary buttons stay solid espresso.
- Tap targets are at least 44px.

**Charts** (simple, no AI features)
- Line chart: sales as an espresso line, forecast as a green dashed line with a shaded likely range.
- Waterfall: usual amount, plus or minus each signal, equals tomorrow.
- Hourly area chart: tomorrow against a dashed usual line, busiest window highlighted.
- Donut: tomorrow's item mix. Sparklines: each item's last 7 days in table rows.
- Change chips: mustard tint for up, green tint for down, gray for no change.

**Wording across industries**
- Supported shop types: bakery (default), coffee shop, dessert shop, boba shop, grocer or deli, gift shop, food cart.
- "Bake sheet" for bakeries, "Prep sheet" for everyone else. Units come from the shop type (doz, batch, gal, lb, units).

## Using the logo without React

This app is plain Vite, so copy `logo/proof-logo.css` into the page and paste the SVG markup from `logo/proof-logo-static.svg`, adding `class="proof-logo pl--idle"` to the `<svg>` (or `pl--thinking`, `pl--ready`, `pl--intro`). The group classes the CSS needs (`pl-dough`, `pl-eyes`, `pl-smile`) are listed in `logo/ProofLogo.tsx`.
