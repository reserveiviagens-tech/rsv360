import {
  INGRESSOS_CART_STORAGE_KEY,
  type IngressosCartState,
  type IngressosLineItem,
} from "@/lib/ingressos/ingressos-cart-types"
import { parseCartStateJson } from "@/lib/ingressos/ingressos-cart-persistence"
import {
  normalizeVipPointsState,
  readVipPointsFromStorage,
  type VipPointsState,
} from "@/lib/ingressos/vip-points-persistence"
import {
  GLOBAL_CART_STORAGE_KEY,
  GLOBAL_CART_QTY_MAX,
  initialGlobalCartState,
  type GlobalCartLine,
  type GlobalCartLineKind,
  type GlobalCartState,
} from "./global-cart-types"

type PersistedGlobalCartPayload = {
  lines: Record<string, GlobalCartLine>
  visitDateIso: string | null
}

function canUseSessionStorage(): boolean {
  return typeof sessionStorage !== "undefined"
}

function clampLineQty(qty: unknown): number {
  if (typeof qty !== "number" || !Number.isFinite(qty)) return 0
  return Math.min(GLOBAL_CART_QTY_MAX, Math.max(0, Math.floor(qty)))
}

function normalizeKind(value: unknown): GlobalCartLineKind {
  if (value === "hotel" || value === "combo") return value
  return "ingresso"
}

function normalizeLine(id: string, raw: unknown): GlobalCartLine | null {
  if (!raw || typeof raw !== "object") return null
  const record = raw as Record<string, unknown>
  const qty = clampLineQty(record.qty)
  if (qty === 0) return null

  const unitPrice =
    typeof record.unitPrice === "number" && Number.isFinite(record.unitPrice)
      ? Math.max(0, record.unitPrice)
      : 0

  const label = typeof record.label === "string" ? record.label.slice(0, 200) : id

  return {
    id,
    kind: normalizeKind(record.kind),
    qty,
    unitPrice,
    label,
  }
}

function normalizeLines(raw: unknown): Record<string, GlobalCartLine> {
  if (!raw || typeof raw !== "object") return {}
  const entries = Object.entries(raw as Record<string, unknown>)
  const lines: Record<string, GlobalCartLine> = {}
  for (const [id, value] of entries) {
    if (!id.trim()) continue
    const line = normalizeLine(id.trim(), value)
    if (line) lines[line.id] = line
  }
  return lines
}

export function migrateIngressosLineToGlobal(
  ticketId: string,
  line: IngressosLineItem,
): GlobalCartLine {
  return {
    id: ticketId,
    kind: "ingresso",
    qty: clampLineQty(line.qty),
    unitPrice:
      typeof line.unitPrice === "number" && Number.isFinite(line.unitPrice)
        ? Math.max(0, line.unitPrice)
        : 0,
    label: typeof line.label === "string" ? line.label.slice(0, 200) : ticketId,
  }
}

export function migrateIngressosCartToGlobal(
  ingressos: IngressosCartState,
): PersistedGlobalCartPayload {
  const lines: Record<string, GlobalCartLine> = {}
  for (const [ticketId, line] of Object.entries(ingressos.lines ?? {})) {
    const migrated = migrateIngressosLineToGlobal(ticketId, line)
    if (migrated.qty > 0) {
      lines[migrated.id] = migrated
    }
  }
  return {
    lines,
    visitDateIso: ingressos.visitDateIso ?? null,
  }
}

export function parseGlobalCartPayload(raw: string): PersistedGlobalCartPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedGlobalCartPayload>
    if (!parsed || typeof parsed !== "object") return null
    return {
      lines: normalizeLines(parsed.lines),
      visitDateIso:
        typeof parsed.visitDateIso === "string" ? parsed.visitDateIso.slice(0, 32) : null,
    }
  } catch {
    return null
  }
}

export function serializeGlobalCartPayload(payload: PersistedGlobalCartPayload): string {
  return JSON.stringify(payload)
}

export function readIngressosCartFromSessionStorage(): IngressosCartState | null {
  if (!canUseSessionStorage()) return null
  const raw = sessionStorage.getItem(INGRESSOS_CART_STORAGE_KEY)
  if (!raw) return null
  return parseCartStateJson(raw)
}

export function readGlobalCartPayloadFromSessionStorage(): PersistedGlobalCartPayload | null {
  if (!canUseSessionStorage()) return null
  const raw = sessionStorage.getItem(GLOBAL_CART_STORAGE_KEY)
  if (!raw) return null
  return parseGlobalCartPayload(raw)
}

export function writeGlobalCartPayloadToSessionStorage(
  payload: PersistedGlobalCartPayload,
): void {
  if (!canUseSessionStorage()) return
  sessionStorage.setItem(GLOBAL_CART_STORAGE_KEY, serializeGlobalCartPayload(payload))
}

export function buildPersistedPayload(state: GlobalCartState): PersistedGlobalCartPayload {
  return {
    lines: state.lines,
    visitDateIso: state.visitDateIso,
  }
}

export function hydrateVipFromStorage(): VipPointsState {
  return normalizeVipPointsState(readVipPointsFromStorage())
}

export function shouldMigrateFromIngressosCart(
  payload: PersistedGlobalCartPayload | null,
): boolean {
  if (!payload) return true
  return Object.keys(payload.lines).length === 0 && !payload.visitDateIso
}

export function loadHydratedGlobalCartState(): GlobalCartState {
  const vip = hydrateVipFromStorage()
  let payload = readGlobalCartPayloadFromSessionStorage()

  if (shouldMigrateFromIngressosCart(payload)) {
    const legacy = readIngressosCartFromSessionStorage()
    if (legacy && (Object.keys(legacy.lines).length > 0 || legacy.visitDateIso)) {
      payload = migrateIngressosCartToGlobal(legacy)
      writeGlobalCartPayloadToSessionStorage(payload)
    }
  }

  return {
    lines: payload?.lines ?? {},
    visitDateIso: payload?.visitDateIso ?? null,
    vip: {
      points: vip.points,
      completedMissionIds: vip.completedMissionIds,
    },
  }
}