import type { GlobalCartCatalogMeta } from "./global-cart-types"
import {
  GLOBAL_CART_QTY_MAX,
  GLOBAL_CART_QTY_MIN,
  initialGlobalCartState,
  type GlobalCartLine,
  type GlobalCartState,
  type GlobalCartSummary,
} from "./global-cart-types"

export type SetGlobalLineMeta = GlobalCartCatalogMeta

function clampQty(qty: number): number {
  return Math.min(GLOBAL_CART_QTY_MAX, Math.max(GLOBAL_CART_QTY_MIN, qty))
}

function normalizeLine(
  id: string,
  nextQty: number,
  meta?: SetGlobalLineMeta,
  existing?: GlobalCartLine,
): GlobalCartLine {
  const kind = meta?.kind ?? existing?.kind ?? "ingresso"
  return {
    id,
    kind,
    qty: nextQty,
    unitPrice: meta?.unitPrice ?? existing?.unitPrice ?? 0,
    label: meta?.label ?? existing?.label ?? id,
    meta: existing?.meta,
  }
}

export function setLineQty(
  state: GlobalCartState,
  itemId: string,
  qty: number,
  meta?: SetGlobalLineMeta,
): GlobalCartState {
  const nextQty = clampQty(qty)
  if (nextQty === 0) {
    return clearLine(state, itemId)
  }

  const existing = state.lines[itemId]
  const line = normalizeLine(itemId, nextQty, meta, existing)

  return {
    ...state,
    lines: {
      ...state.lines,
      [itemId]: line,
    },
  }
}

export function clearLine(state: GlobalCartState, itemId: string): GlobalCartState {
  if (!state.lines[itemId]) return state
  const { [itemId]: _removed, ...rest } = state.lines
  return { ...state, lines: rest }
}

export function clearAll(state: GlobalCartState): GlobalCartState {
  return { ...state, lines: {} }
}

export function setVisitDate(
  state: GlobalCartState,
  visitDateIso: string | null,
): GlobalCartState {
  return { ...state, visitDateIso }
}

export function addComboTicketIds(
  state: GlobalCartState,
  ticketIds: string[],
  catalog: Record<string, SetGlobalLineMeta>,
): GlobalCartState {
  let next = state
  for (const itemId of ticketIds) {
    const meta = catalog[itemId]
    if (!meta) continue
    const current = next.lines[itemId]?.qty ?? 0
    next = setLineQty(next, itemId, Math.min(GLOBAL_CART_QTY_MAX, current + 1), meta)
  }
  return next
}

export function completeVipMission(
  state: GlobalCartState,
  missionId: string,
  earnedPoints: number,
): GlobalCartState {
  const trimmed = missionId.trim()
  if (!trimmed || state.vip.completedMissionIds.includes(trimmed)) {
    return state
  }
  const safePoints =
    typeof earnedPoints === "number" && Number.isFinite(earnedPoints)
      ? Math.max(0, Math.floor(earnedPoints))
      : 0

  return {
    ...state,
    vip: {
      points: state.vip.points + safePoints,
      completedMissionIds: [...state.vip.completedMissionIds, trimmed],
    },
  }
}

export function mergeVipState(
  state: GlobalCartState,
  vip: GlobalCartState["vip"],
): GlobalCartState {
  return { ...state, vip }
}

export function summarizeCart(state: GlobalCartState): GlobalCartSummary {
  const values = Object.values(state.lines)
  const totalItems = values.reduce((sum, line) => sum + line.qty, 0)
  const subtotal = values.reduce((sum, line) => sum + line.qty * line.unitPrice, 0)
  return { totalItems, subtotal }
}

export function getLineQty(state: GlobalCartState, itemId: string): number {
  return state.lines[itemId]?.qty ?? 0
}

export function emptyGlobalCartState(): GlobalCartState {
  return { ...initialGlobalCartState }
}