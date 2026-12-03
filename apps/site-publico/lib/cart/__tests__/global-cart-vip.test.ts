import { VIP_POINTS_STORAGE_KEY } from "@/lib/ingressos/vip-points-persistence"
import { completeVipMission } from "../global-cart-reducer"
import { initialGlobalCartState } from "../global-cart-types"
import {
  hydrateVipFromStorage,
  loadHydratedGlobalCartState,
} from "../global-cart-persistence"
import { writeVipPointsToStorage } from "@/lib/ingressos/vip-points-persistence"

describe("global-cart VIP", () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it("hydrateVipFromStorage reads rsv360_vip_points_v1", () => {
    localStorage.setItem(
      VIP_POINTS_STORAGE_KEY,
      JSON.stringify({ points: 120, completedMissionIds: ["m1"] }),
    )
    const vip = hydrateVipFromStorage()
    expect(vip.points).toBe(120)
    expect(vip.completedMissionIds).toEqual(["m1"])
  })

  it("loadHydratedGlobalCartState merges VIP from localStorage", () => {
    localStorage.setItem(
      VIP_POINTS_STORAGE_KEY,
      JSON.stringify({ points: 80, completedMissionIds: ["share"] }),
    )
    const state = loadHydratedGlobalCartState()
    expect(state.vip.points).toBe(80)
    expect(state.vip.completedMissionIds).toContain("share")
  })

  it("completeVipMission updates in-memory vip state consistently with persistence helper", () => {
    const next = completeVipMission(initialGlobalCartState, "quiz", 25)
    writeVipPointsToStorage(next.vip)
    const raw = localStorage.getItem(VIP_POINTS_STORAGE_KEY)
    expect(raw).toContain('"points":25')
    expect(raw).toContain("quiz")
  })
})