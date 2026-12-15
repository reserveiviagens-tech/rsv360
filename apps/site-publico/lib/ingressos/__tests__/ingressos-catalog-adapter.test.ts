import {
  getIngressosDeckTabs,
  partitionTicketsForDeck,
  toCatalogItem,
  type IngressosTicketInput,
} from "../ingressos-catalog-adapter"

const MOCK_TICKETS: IngressosTicketInput[] = [
  {
    id: "hot-park",
    name: "Hot Park",
    price: 189,
    originalPrice: 220,
    ghostBenefitText: "Economize R$ 31",
  },
  {
    id: "sunset-edition",
    name: "Ingresso VIP — Sunset Edition",
    price: 320,
    originalPrice: 420,
    ghostBenefitText: "6x sem juros no cartão",
  },
  {
    id: "meia-entrada-idoso",
    name: "Meia-Entrada — Idoso (60+)",
    price: 95,
    originalPrice: 190,
    tab: "meia-entrada",
  },
  {
    id: "meia-entrada-estudante",
    name: "Meia-Entrada — Estudante",
    price: 50,
    originalPrice: 100,
    tab: "meia-entrada",
  },
]

describe("ingressos-catalog-adapter", () => {
  it("exclui meia-entrada e omite aba quando enableHalfPrice é false", () => {
    const items = partitionTicketsForDeck(
      MOCK_TICKETS.map((t) => ({
        id: t.id,
        name: t.name ?? t.id,
        description: "",
        price: t.price,
        originalPrice: t.originalPrice,
        image: "",
        features: [],
        location: "",
        duration: "",
        ageGroup: "",
        tab: t.tab,
        ghostBenefitText: t.ghostBenefitText,
      })),
      false,
    )
    const tabs = getIngressosDeckTabs(false)

    expect(items.some((i) => i.id.startsWith("meia-entrada"))).toBe(false)
    expect(items).toHaveLength(2)
    expect(tabs).toHaveLength(1)
    expect(tabs[0]?.id).toBe("parques-vip")
  })

  it("inclui meia-entrada quando enableHalfPrice é true", () => {
    const items = partitionTicketsForDeck(
      MOCK_TICKETS.map((t) => ({
        id: t.id,
        name: t.name ?? t.id,
        description: "",
        price: t.price,
        originalPrice: t.originalPrice,
        image: "",
        features: [],
        location: "",
        duration: "",
        ageGroup: "",
        tab: t.tab,
      })),
      true,
    )
    const tabs = getIngressosDeckTabs(true)

    expect(items).toHaveLength(4)
    expect(tabs).toHaveLength(2)
    expect(tabs[1]?.id).toBe("meia-entrada")
    expect(tabs[1]?.notice).toContain("Comprovação obrigatória")
  })

  it("preserva ghostBenefitText e gamificação VIP", () => {
    const vipItem = toCatalogItem(MOCK_TICKETS[1])
    expect(vipItem.ghostBenefit?.copy).toBe("6x sem juros no cartão")
    expect(vipItem.gamification?.requiredPoints).toBe(500)
  })
})