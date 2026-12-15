export const VIP_POINTS_STORAGE_KEY = "rsv360_vip_points_v1"

export interface VipPointsState {
  points: number
  completedMissionIds: string[]
}

export const DEFAULT_VIP_POINTS_STATE: VipPointsState = {
  points: 0,
  completedMissionIds: [],
}

function canUseStorage(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  )
}

export function normalizeVipPointsState(raw: unknown): VipPointsState {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_VIP_POINTS_STATE }
  }

  const record = raw as Record<string, unknown>
  const rawPoints =
    typeof record.points === "number" && Number.isFinite(record.points)
      ? Math.max(0, Math.floor(record.points))
      : 0

  const rawMissions = Array.isArray(record.completedMissionIds)
    ? Array.from(
        new Set(
          record.completedMissionIds.filter(
            (id): id is string => typeof id === "string" && id.trim().length > 0,
          ),
        ),
      )
    : []

  return {
    points: rawPoints,
    completedMissionIds: rawMissions,
  }
}

export function readVipPointsFromStorage(): VipPointsState {
  if (!canUseStorage()) {
    return { ...DEFAULT_VIP_POINTS_STATE }
  }

  try {
    const raw = window.localStorage.getItem(VIP_POINTS_STORAGE_KEY)
    if (!raw) {
      return { ...DEFAULT_VIP_POINTS_STATE }
    }
    return normalizeVipPointsState(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_VIP_POINTS_STATE }
  }
}

export function writeVipPointsToStorage(state: VipPointsState): void {
  if (!canUseStorage()) {
    return
  }

  try {
    const normalized = normalizeVipPointsState(state)
    window.localStorage.setItem(
      VIP_POINTS_STORAGE_KEY,
      JSON.stringify(normalized),
    )
  } catch {
    // quota / private mode
  }
}

export function clearVipPointsStorage(): void {
  if (!canUseStorage()) {
    return
  }

  try {
    window.localStorage.removeItem(VIP_POINTS_STORAGE_KEY)
  } catch {
    // noop
  }
}