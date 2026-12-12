# Proof logo: animation kit

The rising-dough mark for Proof, with four animation states. This kit is built for a React or Next.js app, but the SVG and CSS work anywhere.

## Files

| File | What it is |
|---|---|
| `ProofLogo.tsx` | React component. Props: `size`, `state`, `playKey`, `face`, `shine`, `colors`, `title`. |
| `proof-logo.css` | All keyframes and state classes. Imported by `ProofLogo.tsx`. |
| `proof-logo.svg` | Standalone animated SVG (idle state). Works in an `<img>` tag or as a favicon. |
| `proof-logo-thinking.svg` | Standalone animated SVG (thinking state), for loading screens. |
| `proof-logo-static.svg` | No animation, full detail. |
| `proof-logo-small.svg` | No face or shine. Use under about 28px. |
| `proof-app-icon.svg` / `proof-app-icon-1024.png` | App icon: mark on brick. |
| `proof-logo-512.png` | Static PNG of the mark. |
| `preview.html` | Open in a browser to see every state, with replay buttons. |

## Usage (React)

```tsx
import { ProofLogo } from "@/components/ProofLogo";

<ProofLogo size={40} />                                  // idle (default)
<ProofLogo size={120} state="intro" />                   // splash screen, plays once then idles
<ProofLogo size={64} state="thinking" title="Finding catering requests" />
<ProofLogo size={64} state="ready" playKey={requestId} />  // replay whenever the key changes
<ProofLogo size={24} face={false} shine={false} />       // tiny: nav, favicons
<ProofLogo size={96} colors={{ dough: "#F2C46D" }} />    // lighter dough on dark or brick backgrounds
<ProofLogo size={32} title={null} />                     // decorative, hidden from screen readers
```

Put `ProofLogo.tsx` and `proof-logo.css` in the same folder (for example `components/`). If the app uses CSS Modules or Tailwind only, move the import of `proof-logo.css` into your global stylesheet.

## When to use each state

| State | Use it for | Plays |
|---|---|---|
| `intro` | First launch, splash screen, finishing onboarding | Once (1.4s), then idles |
| `idle` | Default: header, empty states, the hero card | Loops |
| `thinking` | While String is searching or a request is loading | Loops |
| `ready` | The moment a new request is matched or an order is paid | Once (0.8s), then idles |
| `static` | Print, exports, places where motion distracts | Never |

All motion stops when the device has "Reduce motion" turned on.

## Animation spec

The viewBox is `0 0 120 120`. The dough scales from its base, the point where it meets the pan rim (`60, 76`). The pan never moves.

| Name | Duration | Easing | Keyframes (scaleX, scaleY of the dough) |
|---|---|---|---|
| Rise (idle) | 3.2s, infinite | ease-in-out | 0%: (1.03, .86) → 50%: (.98, 1.06) → 100%: (1.03, .86) |
| Blink | 6.4s, infinite | ease-in-out | Eyes scaleY 1 → .2 at 95% → 1 |
| Rise (thinking) | 1.2s, infinite | ease-in-out | Same as idle rise, faster |
| Wobble (thinking) | 1.2s, infinite | ease-in-out | Rotate −2.5° → 2.5° around the dough base |
| Pop (ready) | 0.8s, once | cubic-bezier(.34, 1.56, .64, 1) | (1, .86) → (.9, 1.22) → (1.06, .94) → (.98, 1.03) → (1, 1) |
| Grin (ready) | 0.8s, once | cubic-bezier(.34, 1.56, .64, 1) | Smile scales to (1.3, 1.35) at 40%, back to 1 |
| Intro | 1.4s, once | cubic-bezier(.22, 1, .36, 1) | (.9, .12) → (.97, 1.1) → (1.02, .96) → (1, 1). Face fades in over the second half |

## Colors (Brownstone Morning)

| Name | Hex | Used for |
|---|---|---|
| Mustard | `#E0A526` | Dough (on light backgrounds) |
| Mustard light | `#F2C46D` | Dough (on brick or dark backgrounds) |
| Espresso | `#2A1A12` | Pan, face |
| Steamed milk | `#F1E6D4` | Pan on dark backgrounds |
| Brick | `#B23A2B` | App icon background |
| Shine | `#FFF6E4` at 70% | Highlight on the dough |

## Porting to other platforms

- **SwiftUI / React Native:** use the path data in `ProofLogo.tsx` and the table above. Scale the dough with its anchor at the bottom center, the point (60, 76) in the 120 × 120 box.
- **Lottie:** import `proof-logo-static.svg` into After Effects (or LottieFiles' SVG import) and keyframe the dough layer from the spec table.
