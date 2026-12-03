"use client"

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react"
import type { CatalogItem } from "@/components/catalog/types"
import { GlobalCartProvider, useGlobalCartContext } from "@/components/cart/GlobalCartProvider"
import { useGlobalCartIngressosFacade } from "@/lib/cart/ingressos-cart-facade"
import type { IngressosCartFacadeValue } from "@/lib/cart/ingressos-cart-facade"
import type { IngressosTicket } from "@/lib/ingressos/catalog-data"
import { partitionTicketsForDeck } from "@/lib/ingressos/ingressos-catalog-adapter"

export type IngressosCartContextValue = IngressosCartFacadeValue

const IngressosCartContext = createContext<IngressosCartContextValue | null>(null)

function IngressosCartFacadeBridge({
  catalogById,
  children,
}: {
  catalogById: Record<string, CatalogItem>
  children: ReactNode
}) {
  const global = useGlobalCartContext()
  const value = useMemo(
    (): IngressosCartContextValue =>
      useGlobalCartIngressosFacade(global, catalogById),
    [global, catalogById],
  )

  return (
    <IngressosCartContext.Provider value={value}>{children}</IngressosCartContext.Provider>
  )
}

/**
 * @deprecated Prefer `GlobalCartProvider` + `useGlobalCart` em novos fluxos (Fatia 4).
 * Mantém contrato legado de ingressos via facade.
 */
export function IngressosCartProvider({
  tickets,
  children,
}: {
  tickets: IngressosTicket[]
  children: ReactNode
}) {
  const catalogItems = useMemo(
    () => partitionTicketsForDeck(tickets, true, null),
    [tickets],
  )
  const catalogById = useMemo(
    () => Object.fromEntries(catalogItems.map((item) => [item.id, item])),
    [catalogItems],
  )

  return (
    <GlobalCartProvider catalogItems={catalogItems}>
      <IngressosCartFacadeBridge catalogById={catalogById}>
        {children}
      </IngressosCartFacadeBridge>
    </GlobalCartProvider>
  )
}

export function useIngressosCart(): IngressosCartContextValue {
  const ctx = useContext(IngressosCartContext)
  if (!ctx) {
    throw new Error("useIngressosCart must be used within IngressosCartProvider")
  }
  return ctx
}