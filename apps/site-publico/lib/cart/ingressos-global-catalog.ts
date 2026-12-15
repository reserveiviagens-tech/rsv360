import type { CatalogItem } from "@/components/catalog/types"
import { getPartnerHotelsCatalogItems } from "@/lib/hotels/hotels-catalog-adapter"
import { buildComboCatalogItems } from "@/lib/ingressos/combos-catalog-adapter"
import type { IngressosTicket } from "@/lib/ingressos/catalog-data"
import { partitionTicketsForDeck } from "@/lib/ingressos/ingressos-catalog-adapter"
import type { IngressosCitySlug } from "@/lib/ingressos/query-intent"

export type BuildIngressosGlobalCatalogOptions = {
  city?: IngressosCitySlug
  enableHalfPrice?: boolean
  hotelLimit?: number
}

/** Catálogo unificado para GlobalCart + decks multi-domínio na página /ingressos. */
export function buildIngressosGlobalCatalogItems(
  tickets: IngressosTicket[],
  options: BuildIngressosGlobalCatalogOptions = {},
): CatalogItem[] {
  const city = options.city ?? "caldas-novas"
  const enableHalfPrice = options.enableHalfPrice ?? true
  const ingressos = partitionTicketsForDeck(tickets, enableHalfPrice, null)
  const hotels = getPartnerHotelsCatalogItems({ limit: options.hotelLimit ?? 8 })
  const combos = buildComboCatalogItems(tickets, city)

  const byId = new Map<string, CatalogItem>()
  for (const item of [...ingressos, ...hotels, ...combos]) {
    byId.set(item.id, item)
  }
  return Array.from(byId.values())
}