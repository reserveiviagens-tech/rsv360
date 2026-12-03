import { INGRESSOS_CART_STORAGE_KEY } from "@/lib/ingressos/ingressos-cart-types"
import {
  GLOBAL_CART_STORAGE_KEY,
  initialGlobalCartState,
} from "../global-cart-types"
import {
  loadHydratedGlobalCartState,
  migrateIngressosCartToGlobal,
  migrateIngressosLineToGlobal,
} from "../global-cart-persistence"

describe("global-cart migration", () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it("migrateIngressosLineToGlobal maps ticketId to id with kind ingresso", () => {
    const line = migrateIngressosLineToGlobal("hot-park", {
      ticketId: "hot-park",
      qty: 2,
      unitPrice: 189,
      label: "Hot Park",
    })
    expect(line).toEqual({
      id: "hot-park",
      kind: "ingresso",
      qty: 2,
      unitPrice: 189,
      label: "Hot Park",
    })
  })

  it("loadHydratedGlobalCartState migrates legacy ingressos session when global is empty", () => {
    sessionStorage.setItem(
      INGRESSOS_CART_STORAGE_KEY,
      JSON.stringify({
        lines: {
          "hot-park": {
            ticketId: "hot-park",
            qty: 1,
            unitPrice: 189,
            label: "Hot Park",
          },
        },
        visitDateIso: "2026-06-01",
      }),
    )

    const state = loadHydratedGlobalCartState()
    expect(state.lines["hot-park"]?.kind).toBe("ingresso")
    expect(state.visitDateIso).toBe("2026-06-01")

    const persisted = sessionStorage.getItem(GLOBAL_CART_STORAGE_KEY)
    expect(persisted).toBeTruthy()
    expect(JSON.parse(persisted!).lines["hot-park"].kind).toBe("ingresso")
  })

  it("prefers existing global cart over legacy ingressos", () => {
    sessionStorage.setItem(
      GLOBAL_CART_STORAGE_KEY,
      JSON.stringify({
        lines: {
          "hotel-x": {
            id: "hotel-x",
            kind: "hotel",
            qty: 1,
            unitPrice: 400,
            label: "Hotel X",
          },
        },
        visitDateIso: null,
      }),
    )
    sessionStorage.setItem(
      INGRESSOS_CART_STORAGE_KEY,
      JSON.stringify({
        lines: {
          "hot-park": {
            ticketId: "hot-park",
            qty: 9,
            unitPrice: 1,
            label: "Legacy",
          },
        },
        visitDateIso: "2026-01-01",
      }),
    )

    const state = loadHydratedGlobalCartState()
    expect(state.lines["hotel-x"]?.kind).toBe("hotel")
    expect(state.lines["hot-park"]).toBeUndefined()
    expect(state.visitDateIso).toBeNull()
  })

  it("returns initial structure when both storages are empty", () => {
    const state = loadHydratedGlobalCartState()
    expect(state.lines).toEqual(initialGlobalCartState.lines)
    expect(state.visitDateIso).toBeNull()
  })
})