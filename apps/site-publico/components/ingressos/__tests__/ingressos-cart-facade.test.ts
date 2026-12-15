import type { CatalogItem } from "@/components/catalog/types"
import type { GlobalCartContextValue } from "@/lib/cart/global-cart-types"
import { useGlobalCartIngressosFacade } from "@/lib/cart/ingressos-cart-facade"

const catalogItem: CatalogItem = {
  id: "hot-park",
  domain: "ingresso",
  tabId: "parques",
  title: "Hot Park",
  location: "Rio Quente",
  subtitle: "",
  badge: "",
  rating: "4.8",
  originalPrice: 189,
  price: 189,
  image: "/img.png",
}

function makeGlobal(overrides: Partial<GlobalCartContextValue> = {}): GlobalCartContextValue {
  return {
    state: {
      lines: {
        "hot-park": {
          id: "hot-park",
          kind: "ingresso",
          qty: 2,
          unitPrice: 189,
          label: "Hot Park",
        },
      },
      visitDateIso: "2026-07-01",
      vip: { points: 0, completedMissionIds: [] },
    },
    summary: { totalItems: 2, subtotal: 378 },
    getQty: (id) => (id === "hot-park" ? 2 : 0),
    setQtyForCatalogItem: jest.fn(),
    clearLine: jest.fn(),
    clearAll: jest.fn(),
    setVisitDate: jest.fn(),
    userPoints: 0,
    completeVipMission: jest.fn(),
    canPurchaseCatalogItem: () => true,
    addComboTicketIds: jest.fn(),
    ...overrides,
  }
}

describe("ingressos-cart-facade", () => {
  it("maps global ingresso lines to IngressosCartState shape", () => {
    const global = makeGlobal()
    const facade = useGlobalCartIngressosFacade(global, { "hot-park": catalogItem })
    expect(facade.state.visitDateIso).toBe("2026-07-01")
    expect(facade.state.lines["hot-park"]).toEqual({
      ticketId: "hot-park",
      qty: 2,
      unitPrice: 189,
      label: "Hot Park",
    })
    expect(facade.summary.subtotal).toBe(378)
  })

  it("setQty resolves ticket via catalog and calls setQtyForCatalogItem", () => {
    const setQtyForCatalogItem = jest.fn()
    const global = makeGlobal({ setQtyForCatalogItem })
    const facade = useGlobalCartIngressosFacade(global, { "hot-park": catalogItem })
    facade.setQty("hot-park", 3)
    expect(setQtyForCatalogItem).toHaveBeenCalledWith(catalogItem, 3)
  })

  it("ignores non-ingresso lines in facade state", () => {
    const global = makeGlobal({
      state: {
        lines: {
          "hotel-1": {
            id: "hotel-1",
            kind: "hotel",
            qty: 1,
            unitPrice: 500,
            label: "Hotel",
          },
        },
        visitDateIso: null,
        vip: { points: 0, completedMissionIds: [] },
      },
      summary: { totalItems: 1, subtotal: 500 },
    })
    const facade = useGlobalCartIngressosFacade(global, { "hot-park": catalogItem })
    expect(facade.state.lines["hotel-1"]).toBeUndefined()
    expect(facade.summary.subtotal).toBe(0)
  })
})