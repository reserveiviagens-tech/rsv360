import type { Transition } from "framer-motion"

export const DECK_SPRING: Transition = {
  type: "spring",
  stiffness: 290,
  damping: 26,
  mass: 0.9,
}

export const HEART_SPRING: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 14,
}

export const GHOST_BADGE_SPRING: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 24,
}

export const GHOST_BADGE_TIMING = {
  autoShowDelayMs: 600,
  clickShowDelayMs: 50,
  autoHideAfterMs: 3400,
  clickHideAfterMs: 2600,
} as const