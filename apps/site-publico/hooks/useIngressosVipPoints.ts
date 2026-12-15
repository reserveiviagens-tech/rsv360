"use client"

import { useState, useEffect, useCallback } from "react"
import type { CatalogItem } from "@/components/catalog/types"
import type { VipMission } from "@/components/catalog/VipMissionsModal"
import {
  DEFAULT_VIP_POINTS_STATE,
  readVipPointsFromStorage,
  writeVipPointsToStorage,
  type VipPointsState,
} from "@/lib/ingressos/vip-points-persistence"

export function isCatalogItemPurchasable(
  item: CatalogItem,
  currentPoints: number,
): boolean {
  if (!item.gamification) {
    return true
  }
  const required = Math.max(0, item.gamification.requiredPoints)
  return currentPoints >= required
}

export function useIngressosVipPoints() {
  const [state, setState] = useState<VipPointsState>(DEFAULT_VIP_POINTS_STATE)
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    setState(readVipPointsFromStorage())
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    if (!isHydrated) return
    writeVipPointsToStorage(state)
  }, [state, isHydrated])

  const completeMission = useCallback(
    (mission: VipMission, earnedPoints: number) => {
      const safePoints =
        typeof earnedPoints === "number" && Number.isFinite(earnedPoints)
          ? Math.max(0, Math.floor(earnedPoints))
          : Math.max(0, Math.floor(mission.points))

      setState((prev) => {
        if (prev.completedMissionIds.includes(mission.id)) {
          return prev
        }
        return {
          points: prev.points + safePoints,
          completedMissionIds: [...prev.completedMissionIds, mission.id],
        }
      })
    },
    [],
  )

  const canPurchaseItem = useCallback(
    (item: CatalogItem) => isCatalogItemPurchasable(item, state.points),
    [state.points],
  )

  return {
    userPoints: state.points,
    completedMissionIds: state.completedMissionIds,
    isHydrated,
    completeMission,
    canPurchaseItem,
  }
}