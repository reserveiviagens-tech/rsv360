import { INGRESSOS_TICKETS } from "../catalog-data"
import { buildComboCatalogItems } from "../combos-catalog-adapter"

describe("combos-catalog-adapter", () => {
  it("builds combo catalog item for city when recommendation exists", () => {
    const items = buildComboCatalogItems(INGRESSOS_TICKETS, "caldas-novas")
    expect(items.length).toBeGreaterThan(0)
    expect(items[0].domain).toBe("combo")
    expect(items[0].tabId).toBe("combos")
    expect(items[0].id).toContain("combo-ia-")
  })
})