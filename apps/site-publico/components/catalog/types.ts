export type CatalogDomain = "ingresso" | "hotel" | "combo"

export type GhostBenefitKind = "savings" | "installments" | "urgency"

export interface GhostBenefit {
  copy: string
  kind?: GhostBenefitKind
}

export interface GamificationRule {
  requiredPoints: number
  tierLabel: string
  unlockHint: string
}

export interface CatalogTabConfig {
  id: string
  label: string
  enabled?: boolean
  notice?: string
}

export interface CatalogItem {
  id: string
  domain: CatalogDomain
  tabId: string
  title: string
  location: string
  subtitle: string
  /** Texto longo no drawer de detalhe */
  description?: string
  badge: string
  rating: string
  originalPrice: number
  price: number
  priceSuffix?: string
  image: string
  ghostBenefit?: GhostBenefit
  gamification?: GamificationRule
}

export interface CartEntry {
  item: CatalogItem
  quantity: number
}