import type { Transition } from "motion/react";

export const ease = {
  out: [0.23, 1, 0.32, 1],
  in: [0.4, 0, 1, 1],
  inOut: [0.77, 0, 0.175, 1],
  drawer: [0.32, 0.72, 0, 1],
} as const;

export const dur = { press: 0.1, micro: 0.15, small: 0.2, medium: 0.25, large: 0.35 } as const;

export const spring = {
  snappy: { type: "spring", duration: 0.3, bounce: 0 },
  sheet: { type: "spring", duration: 0.4, bounce: 0 },
  gentle: { type: "spring", duration: 0.5, bounce: 0.15 },
} satisfies Record<string, Transition>;

export const t = {
  enter: (d: number = dur.small): Transition => ({ duration: d, ease: ease.out }),
  exit: (d: number = dur.small): Transition => ({ duration: d * 0.75, ease: ease.in }),
  move: (d: number = dur.medium): Transition => ({ duration: d, ease: ease.inOut }),
};
