import type { Transition } from "framer-motion"

/** Carrossel — inércia e retorno elástico (vídeo hero stack) */
export const DECK_SPRING: Transition = {
  type: "spring",
  stiffness: 310,
  damping: 26,
  mass: 0.9,
}

/** Gestos do deck */
export const DECK_DRAG = {
  offsetThresholdPx: 55,
  velocityThreshold: 300,
  elastic: 0.14,
} as const

/** Indicador de aba deslizante (Rooms → Beachfront no vídeo) */
export const TAB_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.72,
}

/** Bottom sheet / modal VIP e busca */
export const SHEET_SPRING: Transition = {
  type: "spring",
  stiffness: 330,
  damping: 30,
  mass: 0.92,
}

/** Overlay de fundo ao abrir sheet */
export const SHEET_BACKDROP: Transition = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1],
}

/** Toque rápido em CTA (Reserve) */
export const BUTTON_TAP_SPRING: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 22,
}

/** Crossfade card ao trocar índice (blur leve + escala) */
export const CARD_CROSSFADE: Transition = {
  duration: 0.32,
  ease: [0.22, 1, 0.36, 1],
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

/** Shared element card ativo ↔ drawer de detalhe */
export const DECK_ACTIVE_HERO_LAYOUT_ID = "deck-active-hero"

export const GHOST_BADGE_TIMING = {
  autoShowDelayMs: 600,
  clickShowDelayMs: 50,
  autoHideAfterMs: 3400,
  clickHideAfterMs: 2600,
} as const