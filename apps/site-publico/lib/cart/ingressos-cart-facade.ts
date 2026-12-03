import type { CatalogItem } from "@/components/catalog/types"
import type { VipMission } from "@/components/catalog/VipMissionsModal"
import type { ComboIaRecommendation } from "@/lib/ingressos/combo-recommendation"
import type {
  IngressosCartState,
  IngressosCartSummary,
  IngressosLineItem,
} from "@/lib/ingressos/ingressos-cart-types"
import { summarizeCart as summarizeIngressosCart } from "@/lib/ingressos/ingressos-cart-reducer"
import type { GlobalCartContextValue } from "./global-cart-types"

export type IngressosCartFacadeValue = {
  state: IngressosCartState
  summary: IngressosCartSummary
  getQty: (ticketId: string) => number
  setQty: (ticketId: string, qty: number) => void
  clearLine: (ticketId: string) => void
  clearAll: () => void
  setVisitDate: (visitDateIso: string | null) => void
  addComboRecommendation: (recommendation: ComboIaRecommendation) => void
  userPoints: number
  completedMissionIds: string[]
  completeMission: (mission: VipMission, earnedPoints: number) => void
  canPurchaseItem: (item: CatalogItem) => boolean
}

function globalLinesToIngressosLines(
  global: GlobalCartContextValue,
): Record<string, IngressosLineItem> {
  const lines: Record<string, IngressosLineItem> = {}
  for (const line of Object.values(global.state.lines)) {
    if (line.kind !== "ingresso") continue
    lines[line.id] = {
      ticketId: line.id,
      qty: line.qty,
      unitPrice: line.unitPrice,
      label: line.label,
    }
  }
  return lines
}

export function useGlobalCartIngressosFacade(
  global: GlobalCartContextValue,
  catalogById: Record<string, CatalogItem>,
): IngressosCartFacadeValue {
  const ingressosState: IngressosCartState = {
    lines: globalLinesToIngressosLines(global),
    visitDateIso: global.state.visitDateIso,
  }

  const summary =
    ingressosState.lines && Object.keys(ingressosState.lines).length > 0
      ? summarizeIngressosCart(ingressosState)
      : { totalItems: 0, subtotal: 0 }

  return {
    state: ingressosState,
    summary,
    getQty: global.getQty,
    setQty: (ticketId, qty) => {
      const item = catalogById[ticketId]
      if (!item) return
      global.setQtyForCatalogItem(item, qty)
    },
    clearLine: global.clearLine,
    clearAll: global.clearAll,
    setVisitDate: global.setVisitDate,
    addComboRecommendation: (recommendation) => {
      global.addComboTicketIds(recommendation.ticketIds)
    },
    userPoints: global.userPoints,
    completedMissionIds: global.state.vip.completedMissionIds,
    completeMission: (mission, earnedPoints) => {
      global.completeVipMission(mission.id, earnedPoints)
    },
    canPurchaseItem: global.canPurchaseCatalogItem,
  }
}