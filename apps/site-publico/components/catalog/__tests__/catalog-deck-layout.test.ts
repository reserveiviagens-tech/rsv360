import {
  computeCardTransform,
  computeDeckMetrics,
  resolveDeckLayoutMode,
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
    const active = computeCardTransform(0, computeDeckMetrics(390), false, false)
    const back = computeCardTransform(1, computeDeckMetrics(390), false, false)
    expect(active.rotateY).toBe(0)
    expect(back.y).toBeLessThan(0)
    expect(back.scale).toBeLessThan(active.scale)
  })

  it("coverflow lateral reduz opacidade e inclina", () => {
    const metrics = computeDeckMetrics(1200)
    const side = computeCardTransform(1, metrics, false, true)
    expect(side.rotateY).toBe(-11)
    expect(side.opacity).toBe(0.68)
  })
})