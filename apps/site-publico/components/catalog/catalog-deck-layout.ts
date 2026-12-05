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

export const DEFAULT_COVERFLOW_MIN_STAGE_WIDTH = 720
/** Breakpoint específico do deck RSV360 para manter coverflow na coluna central desktop (~566px). */
export const RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH = 520

export type ComputeDeckMetricsOptions = {
  minCoverflowWidth?: number
}

/** ≥minCoverflowWidth (padrão 720px; 520px no deck RSV360): coverflow. Abaixo: stack. */
export function resolveDeckLayoutMode(
  stageWidth: number,
  minCoverflowWidth = DEFAULT_COVERFLOW_MIN_STAGE_WIDTH,
): DeckLayoutMode {
  return stageWidth >= minCoverflowWidth ? "coverflow" : "stack"
}

export function computeDeckMetrics(
  stageWidth: number,
  options?: ComputeDeckMetricsOptions,
): DeckMetrics {
  const minCoverflowWidth =
    options?.minCoverflowWidth ?? DEFAULT_COVERFLOW_MIN_STAGE_WIDTH
  const mode = resolveDeckLayoutMode(stageWidth, minCoverflowWidth)
  const isLargeDesktop = stageWidth >= 1024
  const isDesktop = stageWidth >= 640
  const isCompactCoverflow = stageWidth < DEFAULT_COVERFLOW_MIN_STAGE_WIDTH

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

  /** Leque de 3 cards: ~36% do palco em palcos largos; ~46% no coverflow compacto (520–719px). */
  const cardWidth = isLargeDesktop
    ? Math.min(420, Math.max(300, Math.floor(stageWidth * 0.36)))
    : isDesktop
      ? Math.min(360, Math.max(268, Math.floor(stageWidth * 0.35)))
      : isCompactCoverflow
        ? Math.min(280, Math.max(248, Math.floor(stageWidth * 0.46)))
        : Math.min(300, Math.max(248, Math.floor(stageWidth * 0.34)))

  const cardHeightPx = isLargeDesktop
    ? 508
    : isDesktop
      ? 476
      : isCompactCoverflow
        ? 462
        : 440
  const imageHeightPx = Math.round(
    cardHeightPx * (isCompactCoverflow ? 0.55 : 0.56),
  )
  const stageHeightPx = cardHeightPx + 24

  const maxStepForThreeUp = Math.floor(
    (stageWidth - cardWidth - (isCompactCoverflow ? 24 : 28)) / 2,
  )
  const desiredLateralStep = Math.min(
    cardWidth * 0.78,
    Math.max(
      118,
      Math.floor(
        (stageWidth - cardWidth) * (isCompactCoverflow ? 0.45 : 0.42),
      ),
    ),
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
    // Mantenha profundidade e rotação rasa, não achate completamente
    return {
      x: metrics.mode === "coverflow" ? dist * metrics.lateralStep : 0,
      y: 0,
      scale: 1,
      rotateY: isActive ? 0 : dist * -6, // Rotação rasa simétrica (~±6°) nos cards laterais
      opacity: isActive ? 1 : 0.6,
      z: isActive ? 80 : 40, // Mantenha profundidade reduzida, não zero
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
    rotateY: isActive ? 0 : dist * -22, // Inclinação oposta próxima de ±22° (era -11)
    opacity: isActive ? 1 : 0.68,
    z: isActive ? 120 : -70,
  }
}

/** Limite de cards visíveis no palco (evita face branca do coverflow). */
export function maxVisibleDistance(mode: DeckLayoutMode): number {
  return mode === "stack" ? 2 : 1
}