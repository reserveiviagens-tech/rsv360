import {
  computeCardTransform,
  computeDeckMetrics,
  resolveDeckLayoutMode,
  RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH,
} from "../catalog-deck-layout"

describe("catalog-deck-layout", () => {
  it("usa coverflow em desktop largo", () => {
    expect(resolveDeckLayoutMode(1280)).toBe("coverflow")
    const m = computeDeckMetrics(1280)
    expect(m.mode).toBe("coverflow")
    expect(m.cardWidth).toBeGreaterThanOrEqual(320)
    expect(m.imageHeightPx).toBe(Math.round(m.cardHeightPx * 0.56))
  })

  it("usa stack em viewport estreito", () => {
    expect(resolveDeckLayoutMode(390)).toBe("stack")
    expect(resolveDeckLayoutMode(390, RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH)).toBe("stack")
    const active = computeCardTransform(0, computeDeckMetrics(390), false, false)
    const back = computeCardTransform(1, computeDeckMetrics(390), false, false)
    expect(active.rotateY).toBe(0)
    expect(back.y).toBeLessThan(0)
    expect(back.scale).toBeLessThan(active.scale)
  })

  it("coverflow lateral reduz opacidade e inclina ambos os lados em ±22°", () => {
    const metrics = computeDeckMetrics(1200)
    const leftSide = computeCardTransform(-1, metrics, false, true)
    const rightSide = computeCardTransform(1, metrics, false, true)
    expect(leftSide.rotateY).toBe(22)
    expect(rightSide.rotateY).toBe(-22)
    expect(leftSide.opacity).toBe(0.68)
    expect(rightSide.opacity).toBe(0.68)
    expect(leftSide.z).toBe(-70)
    expect(rightSide.z).toBe(-70)
  })

  it("deck RSV360 ativa coverflow compacto em palco desktop de 566px preservando padrão 720px", () => {
    expect(resolveDeckLayoutMode(566)).toBe("stack")
    expect(resolveDeckLayoutMode(566, RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH)).toBe("coverflow")

    const metrics = computeDeckMetrics(566, {
      minCoverflowWidth: RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH,
    })
    expect(metrics.mode).toBe("coverflow")
    expect(metrics.cardWidth).toBeGreaterThanOrEqual(248)
    expect(metrics.lateralStep).toBeGreaterThanOrEqual(96)

    const left = computeCardTransform(-1, metrics, false, false)
    const center = computeCardTransform(0, metrics, false, false)
    const right = computeCardTransform(1, metrics, false, false)
    expect(center.rotateY).toBe(0)
    expect(left.rotateY).toBe(22)
    expect(right.rotateY).toBe(-22)
    expect(left.x).toBe(-metrics.lateralStep)
    expect(right.x).toBe(metrics.lateralStep)

    const reducedLeft = computeCardTransform(-1, metrics, true, false)
    const reducedActive = computeCardTransform(0, metrics, true, false)
    const reducedRight = computeCardTransform(1, metrics, true, false)
    expect(reducedActive.rotateY).toBe(0)
    expect(reducedActive.z).toBe(80)
    expect(reducedLeft.rotateY).toBe(6)
    expect(reducedRight.rotateY).toBe(-6)
    expect(reducedLeft.z).toBe(40)
    expect(reducedRight.z).toBe(40)
    expect(reducedLeft.x).toBe(-metrics.lateralStep)
    expect(reducedRight.x).toBe(metrics.lateralStep)
  })
})