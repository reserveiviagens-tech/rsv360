import type { CatalogItem } from "@/components/catalog/types"
import type { GlobalCartCatalogMeta, GlobalCartLineKind } from "./global-cart-types"

export function catalogDomainToLineKind(domain: CatalogItem["domain"]): GlobalCartLineKind {
  return domain
}

export function catalogItemToMeta(item: CatalogItem): GlobalCartCatalogMeta {
  return {
    unitPrice: item.price,
    label: item.title,
    kind: catalogDomainToLineKind(item.domain),
  }
}

export function buildCatalogMetaMap(
  items: CatalogItem[],
): Record<string, GlobalCartCatalogMeta> {
  return Object.fromEntries(items.map((item) => [item.id, catalogItemToMeta(item)]))
}