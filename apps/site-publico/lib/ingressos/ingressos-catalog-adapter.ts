import type {
  CatalogItem,
  CatalogTabConfig,
  GamificationRule,
} from "@/components/catalog/types"
import type { IngressosTicket } from "./catalog-data"
import type { IngressosRapidoSlug } from "./query-intent"

export type IngressosDeckTab = "parques-vip" | "meia-entrada"

export interface IngressosTicketInput {
  id: string
  title?: string
  name?: string
  description?: string
  location?: string
  city?: string
  duration?: string
  subtitle?: string
  badge?: string
  discountBadge?: string
  rating?: string | number
  originalPrice?: number
  price: number
  image?: string
  imageUrl?: string
  tab?: IngressosDeckTab
  ghostBenefitText?: string
  gamification?: GamificationRule
  discount?: number
}

const VIP_GAMIFICATION_RULES: Record<string, GamificationRule> = {
  "sunset-edition": {
    requiredPoints: 500,
    tierLabel: "Clube VIP",
    unlockHint:
      "Acumule 500 pts RSV para liberar o Ingresso VIP — Sunset Edition",
  },
  "cabana-vip": {
    requiredPoints: 800,
    tierLabel: "Clube VIP Ouro",
    unlockHint:
      "Acumule 800 pts RSV para liberar a Cabana Exclusiva (Área VIP)",
  },
}

function isHalfPriceTicketId(id: string): boolean {
  return id.startsWith("meia-entrada")
}

function resolveTab(ticket: IngressosTicketInput): IngressosDeckTab {
  if (ticket.tab) return ticket.tab
  return isHalfPriceTicketId(ticket.id) ? "meia-entrada" : "parques-vip"
}

function resolveGamification(
  ticket: IngressosTicketInput,
): GamificationRule | undefined {
  if (ticket.gamification) return ticket.gamification
  if (VIP_GAMIFICATION_RULES[ticket.id]) {
    return VIP_GAMIFICATION_RULES[ticket.id]
  }
  return undefined
}

export function ingressosTicketToInput(ticket: IngressosTicket): IngressosTicketInput {
  return {
    id: ticket.id,
    name: ticket.name,
    description: ticket.description,
    location: ticket.location,
    duration: ticket.duration,
    originalPrice: ticket.originalPrice,
    price: ticket.price,
    image: ticket.image,
    tab: ticket.tab,
    ghostBenefitText: ticket.ghostBenefitText,
    gamification: ticket.gamification,
    discount: ticket.discount,
  }
}

export function toCatalogItem(ticket: IngressosTicketInput): CatalogItem {
  const originalPrice =
    typeof ticket.originalPrice === "number" && ticket.originalPrice > 0
      ? ticket.originalPrice
      : ticket.price
  const savings = Math.max(0, originalPrice - ticket.price)
  const resolvedTab = resolveTab(ticket)

  const defaultBenefit =
    savings > 0 ? `Economize R$ ${savings}` : "Entrada garantida na data"

  const discountPct =
    ticket.discount ??
    (savings > 0 && originalPrice > 0
      ? Math.round((savings / originalPrice) * 100)
      : 0)

  return {
    id: ticket.id,
    domain: "ingresso",
    tabId: resolvedTab,
    title: ticket.title ?? ticket.name ?? ticket.id,
    location: ticket.location ?? ticket.city ?? "Caldas Novas / Rio Quente",
    subtitle:
      ticket.subtitle ??
      ticket.duration ??
      (ticket.description
        ? ticket.description.slice(0, 80)
        : resolvedTab === "meia-entrada"
          ? "Tarifa legal mediante comprovação na portaria"
          : "Dia inteiro • Águas termais"),
    description: ticket.description,
    badge:
      ticket.badge ??
      ticket.discountBadge ??
      (discountPct > 0 ? `-${discountPct}% OFF` : "Disponível"),
    rating: ticket.rating !== undefined ? String(ticket.rating) : "4.9",
    originalPrice,
    price: ticket.price,
    image: ticket.image ?? ticket.imageUrl ?? "",
    ghostBenefit: {
      copy: ticket.ghostBenefitText ?? defaultBenefit,
      kind: savings > 0 ? "savings" : "urgency",
    },
    gamification: resolveGamification(ticket),
  }
}

export function getIngressosDeckTabs(enableHalfPrice: boolean): CatalogTabConfig[] {
  const tabs: CatalogTabConfig[] = [
    {
      id: "parques-vip",
      label: "Parques & VIP",
      enabled: true,
    },
  ]

  if (enableHalfPrice) {
    tabs.push({
      id: "meia-entrada",
      label: "Meia-Entrada Legal",
      enabled: true,
      notice:
        "Comprovação obrigatória: apresente o documento original correspondente na portaria do parque no dia da visita.",
    })
  }

  return tabs
}

export function partitionTicketsForDeck(
  tickets: IngressosTicket[],
  enableHalfPrice: boolean,
  intentFilter?: IngressosRapidoSlug | null,
): CatalogItem[] {
  const inputs = tickets.map(ingressosTicketToInput)
  const filteredByFlag = inputs.filter((ticket) => {
    const tab = resolveTab(ticket)
    if (!enableHalfPrice && tab === "meia-entrada") {
      return false
    }
    return true
  })

  const mapped = filteredByFlag.map(toCatalogItem)

  if (!intentFilter) {
    return mapped
  }

  if (intentFilter === "custo-beneficio") {
    return [...mapped].sort(
      (a, b) =>
        b.originalPrice - b.price - (a.originalPrice - a.price),
    )
  }

  if (intentFilter === "popular") {
    return [...mapped].sort(
      (a, b) => Number(b.rating || 0) - Number(a.rating || 0),
    )
  }

  return mapped
}