"use client"

import React, { useMemo } from "react"
import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "framer-motion"
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Loader2,
} from "lucide-react"
import type { CatalogItem } from "./types"
import { BUTTON_TAP_SPRING, DECK_SPRING } from "./catalog-motion"

interface CartSourceLike {
  getQty: (ticketId: string) => number
  setQty: (ticketId: string, nextQty: number) => void
}

interface OrderSummaryProps {
  items: CatalogItem[]
  cart: CartSourceLike
  onRequestCheckout: () => void | Promise<void>
  isSubmitting?: boolean
  /** Omite aside sticky — conteúdo embutido no card do shell */
  embedMode?: boolean
}

const formatBRL = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

function SummaryBody({
  items,
  cart,
  onRequestCheckout,
  isSubmitting,
}: OrderSummaryProps) {
  const prefersReducedMotion = useReducedMotion()

  const entries = useMemo(() => {
    return items
      .map((item) => ({
        item,
        quantity: cart.getQty(item.id),
      }))
      .filter((entry) => entry.quantity > 0)
  }, [items, cart])

  const totalItems = useMemo(
    () => entries.reduce((sum, e) => sum + e.quantity, 0),
    [entries],
  )

  const subtotal = useMemo(
    () => entries.reduce((sum, e) => sum + e.item.price * e.quantity, 0),
    [entries],
  )

  const totalSavings = useMemo(
    () =>
      entries.reduce(
        (sum, e) =>
          sum + Math.max(0, e.item.originalPrice - e.item.price) * e.quantity,
        0,
      ),
    [entries],
  )

  return (
  <>
      {entries.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-semibold text-slate-600">
            Seu carrinho está vazio
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Adicione ingressos no carrossel para montar sua reserva.
          </p>
        </div>
      ) : (
        <div className="max-h-[300px] space-y-3 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
            {entries.map(({ item, quantity }) => (
              <motion.div
                key={item.id}
                data-testid={`summary-item-${item.id}`}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
              >
                {item.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-12 w-12 shrink-0 rounded-lg bg-blue-100 object-cover"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {item.title}
                  </p>
                  <p className="text-xs font-extrabold text-blue-700">
                    {formatBRL(item.price * quantity)}
                  </p>

                  <div className="mt-1 flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`summary-dec-${item.id}`}
                      aria-label={`Remover uma unidade de ${item.title}`}
                      onClick={() => cart.setQty(item.id, quantity - 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    >
                      {quantity === 1 ? (
                        <Trash2 className="h-3 w-3 text-red-500" />
                      ) : (
                        <Minus className="h-3 w-3" />
                      )}
                    </button>

                    <span
                      data-testid={`summary-qty-${item.id}`}
                      className="min-w-[18px] text-center text-xs font-bold text-slate-800"
                    >
                      {quantity}
                    </span>

                    <button
                      type="button"
                      data-testid={`summary-inc-${item.id}`}
                      aria-label={`Adicionar uma unidade de ${item.title}`}
                      onClick={() => cart.setQty(item.id, quantity + 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        {totalSavings > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" /> Economia total
            </span>
            <span>{formatBRL(totalSavings)}</span>
          </div>
        )}

        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-slate-600">Subtotal</span>
          <span
            data-testid="summary-subtotal"
            className="text-2xl font-black text-slate-900"
          >
            {formatBRL(subtotal)}
          </span>
        </div>

        <motion.button
          type="button"
          data-testid="ingressos-begin-checkout"
          disabled={entries.length === 0 || isSubmitting}
          whileTap={
            prefersReducedMotion || isSubmitting
              ? undefined
              : { scale: 0.96 }
          }
          transition={BUTTON_TAP_SPRING}
          onClick={() => void onRequestCheckout()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <AnimatePresence mode="wait" initial={false}>
            {isSubmitting ? (
              <motion.span
                key="loading"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={
                  prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }
                }
                className="flex items-center gap-2"
              >
                <Loader2
                  className="h-4 w-4 shrink-0 animate-spin"
                  aria-hidden
                />
                <span>Processando...</span>
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={
                  prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }
                }
                className="flex items-center gap-2"
              >
                <span>Ir para pagamento</span>
                <ArrowRight className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>Reserva segura • Confirmação rápida</span>
        </div>
      </div>

      <AnimatePresence>
        {totalItems > 0 && (
          <motion.div
            data-testid="mobile-sticky-checkout-bar"
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-md lg:hidden"
          >
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] font-semibold text-slate-500">
                  {totalItems} {totalItems === 1 ? "ingresso" : "ingressos"}
                </span>
                <span
                  data-testid="mobile-subtotal"
                  className="text-xl font-black text-slate-900"
                >
                  {formatBRL(subtotal)}
                </span>
              </div>

              <motion.button
                type="button"
                data-testid="ingressos-begin-checkout-mobile"
                disabled={isSubmitting}
                whileTap={
                  prefersReducedMotion || isSubmitting
                    ? undefined
                    : { scale: 0.96 }
                }
                transition={BUTTON_TAP_SPRING}
                onClick={() => void onRequestCheckout()}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md disabled:bg-slate-300"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    <span>...</span>
                  </>
                ) : (
                  <>
                    <span>Ir para pagamento</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export function OrderSummary(props: OrderSummaryProps) {
  const { items, cart, embedMode } = props

  const totalItems = useMemo(() => {
    return items.reduce((sum, item) => sum + cart.getQty(item.id), 0)
  }, [items, cart])

  if (embedMode) {
    return (
      <div data-testid="ingressos-cart-summary-panel" className="w-full">
        <SummaryBody {...props} />
      </div>
    )
  }

  return (
    <div data-testid="ingressos-cart-summary-panel" className="w-full">
      <aside className="sticky top-24 hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:block">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Resumo de Compra
            </h3>
          </div>
          {totalItems > 0 && (
            <span
              data-testid="summary-total-items"
              className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700"
            >
              {totalItems} {totalItems === 1 ? "item" : "itens"}
            </span>
          )}
        </div>
        <SummaryBody {...props} />
      </aside>
    </div>
  )
}