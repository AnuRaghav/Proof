import * as React from "react";
import "./proof-logo.css";

export type ProofLogoState = "intro" | "idle" | "thinking" | "ready" | "static";

export type ProofLogoColors = {
  dough?: string; // default mustard
  pan?: string;   // default espresso
  face?: string;  // default espresso
  shine?: string; // default warm white
};

export type ProofLogoProps = {
  /** Rendered width and height in px (the mark is square). */
  size?: number;
  /** Animation state. "ready" and "intro" play once, then settle into idle. */
  state?: ProofLogoState;
  /** Change this value to replay a one-shot state ("ready" or "intro"). */
  playKey?: string | number;
  /** Hide the face for small sizes (under ~28px). */
  face?: boolean;
  /** Show the little shine highlight (looks best at 48px and up). */
  shine?: boolean;
  colors?: ProofLogoColors;
  /** Accessible label. Pass null when the logo is decorative. */
  title?: string | null;
  className?: string;
  style?: React.CSSProperties;
};

export const PROOF_COLORS = {
  espresso: "#2A1A12",
  brick: "#B23A2B",
  awning: "#1F5C4A",
  mustard: "#E0A526",
  mustardLight: "#F2C46D",
  steamedMilk: "#F1E6D4",
  shine: "#FFF6E4",
} as const;

export function ProofLogo({
  size = 64,
  state = "idle",
  playKey,
  face = true,
  shine = true,
  colors,
  title = "Proof",
  className,
  style,
}: ProofLogoProps) {
  const dough = colors?.dough ?? PROOF_COLORS.mustard;
  const pan = colors?.pan ?? PROOF_COLORS.espresso;
  const faceColor = colors?.face ?? PROOF_COLORS.espresso;
  const shineColor = colors?.shine ?? PROOF_COLORS.shine;
  const stroke = size < 48 ? 4.2 : 3.5;
  const labelled = title !== null;

  return (
    <svg
      key={`${state}-${playKey ?? ""}`}
      className={["proof-logo", `pl--${state}`, className].filter(Boolean).join(" ")}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={labelled ? "img" : undefined}
      aria-label={labelled ? title ?? undefined : undefined}
      aria-hidden={labelled ? undefined : true}
      style={style}
    >
      <g transform="translate(6 0) scale(0.9 1)">
        <g className="pl-wobble">
          <g className="pl-dough">
            <path
              d="M30 76C22.5 71 20 61 20 52C20 35 38 24 60 24S100 35 100 52C100 61 97.5 71 90 76Z"
              fill={dough}
            />
            {shine && (
              <ellipse cx="38" cy="35" rx="6" ry="3" transform="rotate(-32 38 35)" fill={shineColor} opacity={0.7} />
            )}
            {face && (
              <g className="pl-face">
                <g className="pl-eyes">
                  <path
                    d="M43.6 44.6c1.6 2.9 5.4 3.6 8.3.6M67.9 45.2c2 2.6 5.9 2.7 8.2-.1"
                    fill="none" stroke={faceColor} strokeWidth={stroke}
                    strokeLinecap="round" strokeLinejoin="round"
                  />
                </g>
                <path
                  className="pl-smile"
                  d="M52.3 53.4c1.9 3.4 5.3 5.4 9.1 4.9c2.3-.3 4.2-1.6 5.5-3.7"
                  fill="none" stroke={faceColor} strokeWidth={stroke}
                  strokeLinecap="round" strokeLinejoin="round"
                />
              </g>
            )}
          </g>
        </g>
        <rect x="12" y="70" width="96" height="11" rx="5.5" fill={pan} />
        <path d="M21 79h78l-4.4 17.2a6 6 0 0 1-5.8 4.5H31.2a6 6 0 0 1-5.8-4.5z" fill={pan} />
      </g>
    </svg>
  );
}

export default ProofLogo;
