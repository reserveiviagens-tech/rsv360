/**
 * Métricas do CatalogDeck3D — alinhado a:
 * - Mock RSV (Gemini): coverflow 3 cards, desktop
 * - Referência motion `carrossel 3D.mp4` (stack + glass hero): mobile
 */

export type DeckLayoutMode = "coverflow" | "stack"

export type DeckCardTransform = {
  x: number
  y: number
  scale: number
  rotateY: number
  opacity: number
  z: number
}

export type DeckMetrics = {
  mode: DeckLayoutMode
  cardWidth: number
  cardHeightPx: number
  imageHeightPx: number
  stageHeightPx: number
  lateralStep: number
  perspective: number
}

/** ≥720px: coverflow (mock ingressos). <720px: stack (vídeo referência). */
export function resolveDeckLayoutMode(stageWidth: number): DeckLayoutMode {
  return stageWidth >= 720 ? "coverflow" : "stack"
}

export function computeDeckMetrics(stageWidth: number): DeckMetrics {
  const mode = resolveDeckLayoutMode(stageWidth)
  const isLargeDesktop = stageWidth >= 1024
  const isDesktop = stageWidth >= 640

  if (mode === "stack") {
    const cardWidth = Math.min(Math.max(260, stageWidth - 40), 360)
    const cardHeightPx = Math.round(cardWidth * 1.32)
    const imageHeightPx = Math.round(cardHeightPx * 0.54)
    const stageHeightPx = cardHeightPx + 48
    return {
      mode,
      cardWidth,
      cardHeightPx,
      imageHeightPx,
      stageHeightPx,
      lateralStep: 0,
      perspective: 1200,
    }
  }

  /** Leque de 3 cards: ~36% do palco (não um único card monopolizando a largura). */
  const cardWidth = isLargeDesktop
    ? Math.min(420, Math.max(300, Math.floor(stageWidth * 0.36)))
    : isDesktop
      ? Math.min(360, Math.max(268, Math.floor(stageWidth * 0.35)))
      : Math.min(300, Math.max(248, Math.floor(stageWidth * 0.34)))

  const cardHeightPx = isLargeDesktop ? 508 : isDesktop ? 476 : 440
  const imageHeightPx = Math.round(cardHeightPx * 0.56)
  const stageHeightPx = cardHeightPx + 24

  const maxStepForThreeUp = Math.floor((stageWidth - cardWidth - 28) / 2)
  const desiredLateralStep = Math.min(
    cardWidth * 0.78,
    Math.max(118, Math.floor((stageWidth - cardWidth) * 0.42)),
  )
  const lateralStep = Math.max(96, Math.min(desiredLateralStep, maxStepForThreeUp))

  return {
    mode,
    cardWidth,
    cardHeightPx,
    imageHeightPx,
    stageHeightPx,
    lateralStep,
    perspective: 1600,
  }
}

export function computeCardTransform(
  dist: number,
  metrics: DeckMetrics,
  prefersReducedMotion: boolean,
  isLargeDesktop: boolean,
): DeckCardTransform {
  const absDist = Math.abs(dist)
  const isActive = dist === 0

  if (prefersReducedMotion) {
    return {
      x: metrics.mode === "coverflow" ? dist * metrics.lateralStep : 0,
      y: 0,
      scale: 1,
      rotateY: 0,
      opacity: isActive ? 1 : 0.6,
      z: 0,
    }
  }

  if (metrics.mode === "stack") {
    if (absDist > 2) {
      return { x: 0, y: 0, scale: 0, rotateY: 0, opacity: 0, z: -200 }
    }
    return {
      x: dist * 14,
      y: -absDist * 22,
      scale: 1 - absDist * 0.09,
      rotateY: 0,
      opacity: isActive ? 1 : Math.max(0.35, 0.72 - absDist * 0.18),
      z: isActive ? 80 : -absDist * 55,
    }
  }

  return {
    x: dist * metrics.lateralStep,
    y: 0,
    scale: isActive ? (isLargeDesktop ? 1.03 : 1) : 0.88,
    rotateY: dist * -11,
    opacity: isActive ? 1 : 0.68,
    z: isActive ? 120 : -70,
  }
}

/** Limite de cards visíveis no palco (evita face branca do coverflow). */
export function maxVisibleDistance(mode: DeckLayoutMode): number {
  return mode === "stack" ? 2 : 1
}