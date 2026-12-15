import { getPartnerHotelsCatalogItems, hotelToCatalogItem } from "../hotels-catalog-adapter"
import { hotelsData } from "@/lib/hotels-data"

describe("hotels-catalog-adapter", () => {
  it("maps hotel to CatalogItem with domain hotel", () => {
    const hotel = hotelsData[0]
    const item = hotelToCatalogItem(hotel)
    expect(item.domain).toBe("hotel")
    expect(item.id).toBe(`hotel-${hotel.id}`)
    expect(item.price).toBe(hotel.price)
    expect(item.tabId).toBe("hospedagem")
  })

  it("getPartnerHotelsCatalogItems returns at most limit", () => {
    const items = getPartnerHotelsCatalogItems({ limit: 3 })
    expect(items.length).toBeLessThanOrEqual(3)
    expect(items.every((i) => i.domain === "hotel")).toBe(true)
  })
})