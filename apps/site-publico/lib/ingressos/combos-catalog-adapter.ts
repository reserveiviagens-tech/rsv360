import type { CatalogItem, CatalogTabConfig } from "@/components/catalog/types"
import type { IngressosTicket } from "./catalog-data"
import { buildComboIaRecommendation } from "./combo-recommendation"
import type { IngressosCitySlug } from "./query-intent"

export const COMBOS_DECK_TAB: CatalogTabConfig = {
  id: "combos",
  label: "Combos parques",
  enabled: true,
  notice: "Combos com hotel entram na fila em breve — checkout atual cobre ingressos.",
}

export function comboRecommendationToCatalogItem(
  recommendation: NonNullable<ReturnType<typeof buildComboIaRecommendation>>,
  city: IngressosCitySlug,
): CatalogItem {
  return {
    id: `combo-ia-${city}`,
    domain: "combo",
    tabId: COMBOS_DECK_TAB.id,
    title: `Combo: ${recommendation.titles.join(" + ")}`,
    location: city === "rio-quente" ? "Rio Quente" : "Caldas Novas",
    subtitle: "Montagem inteligente RSV",
    description:
      "Pacote com desconto sobre a soma dos ingressos selecionados. Adicionar ao carrinho inclui cada ingresso do combo.",
    badge: `-${recommendation.discountPercent}%`,
    rating: "4.9",
    originalPrice: recommendation.subtotal,
    price: recommendation.discountedTotal,
    priceSuffix: "combo",
    image: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=800&h=500&fit=crop",
    ghostBenefit: {
      copy: `Você economiza R$ ${recommendation.savings.toFixed(0)} neste combo`,
      kind: "savings",
    },
  }
}

export function buildComboCatalogItems(
  tickets: IngressosTicket[],
  city: IngressosCitySlug,
): CatalogItem[] {
  const recommendation = buildComboIaRecommendation(tickets, city)
  if (!recommendation) return []
  return [comboRecommendationToCatalogItem(recommendation, city)]
}