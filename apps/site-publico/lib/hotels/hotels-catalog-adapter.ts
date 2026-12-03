import type { CatalogItem, CatalogTabConfig } from "@/components/catalog/types"
import { hotelsData, type Hotel } from "@/lib/hotels-data"

export const HOTELS_DECK_TAB: CatalogTabConfig = {
  id: "hospedagem",
  label: "Hospedagem parceira",
  enabled: true,
}

const PARTNER_LOCATION_HINTS = ["caldas", "rio quente", "goiás", "goias"]

function hotelPrimaryImage(hotel: Hotel): string {
  const first = hotel.images[0]
  if (!first) {
    return "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&h=500&fit=crop"
  }
  if (first.startsWith("http")) return first
  return first.startsWith("/") ? first : `/${first}`
}

function isPartnerHotel(hotel: Hotel): boolean {
  const haystack = `${hotel.location} ${hotel.name}`.toLowerCase()
  return PARTNER_LOCATION_HINTS.some((hint) => haystack.includes(hint))
}

export function hotelToCatalogItem(hotel: Hotel): CatalogItem {
  const originalPrice =
    typeof hotel.originalPrice === "number" && hotel.originalPrice > hotel.price
      ? hotel.originalPrice
      : hotel.price
  const savings = Math.max(0, originalPrice - hotel.price)

  return {
    id: `hotel-${hotel.id}`,
    domain: "hotel",
    tabId: HOTELS_DECK_TAB.id,
    title: hotel.name,
    location: hotel.location,
    subtitle: hotel.features[0] ?? "Hospedagem com parceiro RSV",
    description: hotel.description?.slice(0, 480),
    badge: hotel.discount ? `-${hotel.discount}%` : "Parceiro",
    rating: hotel.rating.toFixed(1),
    originalPrice,
    price: hotel.price,
    priceSuffix: "/noite",
    image: hotelPrimaryImage(hotel),
    ghostBenefit:
      savings > 0
        ? {
            copy: `Economize até R$ ${Math.round(savings)} nesta diária`,
            kind: "savings",
          }
        : undefined,
  }
}

export type PartnerHotelsCatalogOptions = {
  limit?: number
}

export function getPartnerHotelsCatalogItems(
  options: PartnerHotelsCatalogOptions = {},
): CatalogItem[] {
  const limit = options.limit ?? 8
  return hotelsData
    .filter(
      (hotel) =>
        hotel.availability.status !== "sold_out" &&
        hotel.availability.status !== "coming_soon" &&
        isPartnerHotel(hotel),
    )
    .slice(0, limit)
    .map(hotelToCatalogItem)
}