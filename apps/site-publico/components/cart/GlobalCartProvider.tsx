"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react"
import type { CatalogItem } from "@/components/catalog/types"
import { buildCatalogMetaMap } from "@/lib/cart/global-cart-catalog"
import {
  buildPersistedPayload,
  loadHydratedGlobalCartState,
  writeGlobalCartPayloadToSessionStorage,
} from "@/lib/cart/global-cart-persistence"
import {
  addComboTicketIds,
  clearAll,
  clearLine,
  completeVipMission,
  getLineQty,
  setLineQty,
  setVisitDate,
  summarizeCart,
} from "@/lib/cart/global-cart-reducer"
import {
  initialGlobalCartState,
  type GlobalCartContextValue,
  type GlobalCartState,
} from "@/lib/cart/global-cart-types"
import { isCatalogItemPurchasable } from "@/hooks/useIngressosVipPoints"
import { normalizeVipPointsState, writeVipPointsToStorage } from "@/lib/ingressos/vip-points-persistence"

const GlobalCartContext = createContext<GlobalCartContextValue | null>(null)

type CartAction =
  | { type: "HYDRATE"; state: GlobalCartState }
  | { type: "SET_QTY"; itemId: string; qty: number }
  | { type: "CLEAR_LINE"; itemId: string }
  | { type: "CLEAR_ALL" }
  | { type: "SET_VISIT_DATE"; visitDateIso: string | null }
  | { type: "ADD_COMBO"; ticketIds: string[] }
  | { type: "COMPLETE_VIP"; missionId: string; earnedPoints: number }

function globalCartReducer(
  state: GlobalCartState,
  action: CartAction,
  catalog: ReturnType<typeof buildCatalogMetaMap>,
): GlobalCartState {
  switch (action.type) {
    case "HYDRATE":
      return action.state
    case "SET_QTY": {
      const meta = catalog[action.itemId]
      if (!meta) return state
      return setLineQty(state, action.itemId, action.qty, meta)
    }
    case "CLEAR_LINE":
      return clearLine(state, action.itemId)
    case "CLEAR_ALL":
      return clearAll(state)
    case "SET_VISIT_DATE":
      return setVisitDate(state, action.visitDateIso)
    case "ADD_COMBO":
      return addComboTicketIds(state, action.ticketIds, catalog)
    case "COMPLETE_VIP":
      return completeVipMission(state, action.missionId, action.earnedPoints)
    default:
      return state
  }
}

export function GlobalCartProvider({
  catalogItems,
  children,
}: {
  catalogItems: CatalogItem[]
  children: ReactNode
}) {
  const catalog = useMemo(() => buildCatalogMetaMap(catalogItems), [catalogItems])

  const [state, dispatch] = useReducer(
    (prev: GlobalCartState, action: CartAction) => globalCartReducer(prev, action, catalog),
    initialGlobalCartState,
  )

  useEffect(() => {
    const hydrated = loadHydratedGlobalCartState()
    dispatch({ type: "HYDRATE", state: hydrated })
  }, [])

  useEffect(() => {
    writeGlobalCartPayloadToSessionStorage(buildPersistedPayload(state))
    writeVipPointsToStorage(normalizeVipPointsState(state.vip))
  }, [state])

  const summary = useMemo(() => summarizeCart(state), [state])

  const getQty = useCallback((itemId: string) => getLineQty(state, itemId), [state])

  const setQtyForCatalogItem = useCallback(
    (item: CatalogItem, nextQty: number) => {
      dispatch({ type: "SET_QTY", itemId: item.id, qty: nextQty })
    },
    [],
  )

  const clearLineCb = useCallback((itemId: string) => {
    dispatch({ type: "CLEAR_LINE", itemId })
  }, [])

  const clearAllCb = useCallback(() => {
    dispatch({ type: "CLEAR_ALL" })
  }, [])

  const setVisitDateCb = useCallback((visitDateIso: string | null) => {
    dispatch({ type: "SET_VISIT_DATE", visitDateIso })
  }, [])

  const addComboTicketIdsCb = useCallback((ticketIds: string[]) => {
    dispatch({ type: "ADD_COMBO", ticketIds })
  }, [])

  const completeVipMissionCb = useCallback((missionId: string, earnedPoints: number) => {
    dispatch({ type: "COMPLETE_VIP", missionId, earnedPoints })
  }, [])

  const canPurchaseCatalogItem = useCallback(
    (item: CatalogItem) => isCatalogItemPurchasable(item, state.vip.points),
    [state.vip.points],
  )

  const value = useMemo(
    (): GlobalCartContextValue => ({
      state,
      summary,
      getQty,
      setQtyForCatalogItem,
      clearLine: clearLineCb,
      clearAll: clearAllCb,
      setVisitDate: setVisitDateCb,
      userPoints: state.vip.points,
      completeVipMission: completeVipMissionCb,
      canPurchaseCatalogItem,
      addComboTicketIds: addComboTicketIdsCb,
    }),
    [
      state,
      summary,
      getQty,
      setQtyForCatalogItem,
      clearLineCb,
      clearAllCb,
      setVisitDateCb,
      completeVipMissionCb,
      canPurchaseCatalogItem,
      addComboTicketIdsCb,
    ],
  )

  return <GlobalCartContext.Provider value={value}>{children}</GlobalCartContext.Provider>
}

export function useGlobalCartContext(): GlobalCartContextValue {
  const ctx = useContext(GlobalCartContext)
  if (!ctx) {
    throw new Error("useGlobalCart must be used within GlobalCartProvider")
  }
  return ctx
}