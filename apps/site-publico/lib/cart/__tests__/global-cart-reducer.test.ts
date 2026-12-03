import { INGRESSOS_TICKETS } from "@/lib/ingressos/catalog-data"
import { buildCatalogMetaMap } from "../global-cart-catalog"
import {
  addComboTicketIds,
  clearAll,
  completeVipMission,
  getLineQty,
  setLineQty,
  summarizeCart,
} from "../global-cart-reducer"
import { initialGlobalCartState } from "../global-cart-types"

const catalog = buildCatalogMetaMap(
  INGRESSOS_TICKETS.slice(0, 2).map((t) => ({
    id: t.id,
    domain: "ingresso" as const,
    tabId: "parques",
    title: t.name,
    location: "",
    subtitle: "",
    badge: "",
    rating: "",
    originalPrice: t.price,
    price: t.price,
    image: "",
  })),
)

describe("global-cart-reducer", () => {
  it("setLineQty includes kind ingresso from catalog meta", () => {
    const id = INGRESSOS_TICKETS[0].id
    const meta = catalog[id]
    let state = setLineQty(initialGlobalCartState, id, 2, meta)
    expect(state.lines[id]?.kind).toBe("ingresso")
    expect(getLineQty(state, id)).toBe(2)
  })

  it("completeVipMission is idempotent per mission id", () => {
    let state = completeVipMission(initialGlobalCartState, "mission-a", 50)
    expect(state.vip.points).toBe(50)
    state = completeVipMission(state, "mission-a", 50)
    expect(state.vip.points).toBe(50)
    expect(state.vip.completedMissionIds).toEqual(["mission-a"])
  })

  it("summarizeCart and addComboTicketIds mirror ingressos reducer", () => {
    const ids = [INGRESSOS_TICKETS[0].id, INGRESSOS_TICKETS[1].id]
    const state = addComboTicketIds(initialGlobalCartState, ids, catalog)
    const summary = summarizeCart(state)
    expect(summary.totalItems).toBe(2)
    expect(summary.subtotal).toBeGreaterThan(0)

    const cleared = clearAll(state)
    expect(Object.keys(cleared.lines)).toHaveLength(0)
  })
})