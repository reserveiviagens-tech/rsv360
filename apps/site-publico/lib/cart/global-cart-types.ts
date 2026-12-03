import type { CatalogItem } from "@/components/catalog/types"

/** Linha unificada do carrinho global (Fatia 4). */
export type GlobalCartLineKind = "ingresso" | "hotel" | "combo"

export type GlobalCartLine = {
  id: string
  kind: GlobalCartLineKind
  qty: number
  unitPrice: number
  label: string
  meta?: {
    visitDateIso?: string | null
    skuRef?: string
  }
}

export type GlobalCartVipState = {
  points: number
  completedMissionIds: string[]
}

export type GlobalCartState = {
  lines: Record<string, GlobalCartLine>
  visitDateIso: string | null
  vip: GlobalCartVipState
}

export type GlobalCartSummary = {
  totalItems: number
  subtotal: number
}

export const GLOBAL_CART_QTY_MIN = 0 as const
export const GLOBAL_CART_QTY_MAX = 20 as const

export const initialGlobalCartState: GlobalCartState = {
  lines: {},
  visitDateIso: null,
  vip: {
    points: 0,
    completedMissionIds: [],
  },
}

/** Metadados de catálogo para pricing/labels no reducer. */
export type GlobalCartCatalogMeta = {
  unitPrice: number
  label: string
  kind: GlobalCartLineKind
}

export type GlobalCartContextValue = {
  state: GlobalCartState
  summary: GlobalCartSummary
  getQty: (itemId: string) => number
  setQtyForCatalogItem: (item: CatalogItem, nextQty: number) => void
  clearLine: (itemId: string) => void
  clearAll: () => void
  setVisitDate: (visitDateIso: string | null) => void
  userPoints: number
  completeVipMission: (missionId: string, earnedPoints: number) => void
  canPurchaseCatalogItem: (item: CatalogItem) => boolean
  addComboTicketIds: (ticketIds: string[]) => void
}

/** Chave de persistência (migração a partir de rsv-ingressos-cart-v1 na implementação). */
export const GLOBAL_CART_STORAGE_KEY = "rsv-global-cart-v1" as const