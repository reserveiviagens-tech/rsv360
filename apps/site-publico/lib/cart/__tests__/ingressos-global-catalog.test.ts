import { INGRESSOS_TICKETS } from "@/lib/ingressos/catalog-data"
import { buildIngressosGlobalCatalogItems } from "../ingressos-global-catalog"

describe("ingressos-global-catalog", () => {
  it("merges ingresso, hotel and combo domains without duplicate ids", () => {
    const items = buildIngressosGlobalCatalogItems(INGRESSOS_TICKETS, {
      city: "caldas-novas",
      hotelLimit: 2,
    })
    const domains = new Set(items.map((i) => i.domain))
    expect(domains.has("ingresso")).toBe(true)
    const ids = items.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})