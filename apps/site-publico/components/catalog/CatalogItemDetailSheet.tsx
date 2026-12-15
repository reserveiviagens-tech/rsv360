"use client"

import React, { useEffect } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import {
  X,
  MapPin,
  Star,
  Lock,
  Plus,
  Minus,
  Crown,
  Sparkles,
} from "lucide-react"
import type { CatalogItem } from "./types"
import {
  BUTTON_TAP_SPRING,
  DECK_ACTIVE_HERO_LAYOUT_ID,
  DECK_SPRING,
  SHEET_BACKDROP,
  SHEET_SPRING,
} from "./catalog-motion"

export interface CatalogItemDetailSheetProps {
  item: CatalogItem | null
  open: boolean
  onClose: () => void
  quantity: number
  addButtonLabel: string
  userPoints: number
  isVipLocked: boolean
  onAdd: () => void
  onStep: (delta: number) => void
  onConquer: () => void
}

export function CatalogItemDetailSheet({
  item,
  open,
  onClose,
  quantity,
  addButtonLabel,
  userPoints,
  isVipLocked,
  onAdd,
  onStep,
  onConquer,
}: CatalogItemDetailSheetProps) {
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!item) return null

  const qty = Math.max(0, quantity)
  const requiredPts = item.gamification?.requiredPoints ?? 0
  const progressPct =
    requiredPts > 0
      ? Math.min(100, Math.round((userPoints / requiredPts) * 100))
      : 100

  const bodyCopy = item.description ?? item.subtitle

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-testid="catalog-item-detail-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="catalog-detail-title"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, backdropFilter: "blur(0px)" }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 1, backdropFilter: "blur(14px)" }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, backdropFilter: "blur(0px)" }
          }
          transition={prefersReducedMotion ? { duration: 0 } : SHEET_BACKDROP}
          onClick={onClose}
          className="fixed inset-0 z-[45] flex items-end justify-center bg-slate-950/70 sm:items-center sm:p-6"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: "42%", scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: "36%", scale: 0.985, filter: "blur(4px)" }
            }
            transition={prefersReducedMotion ? { duration: 0 } : SHEET_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-slate-200/80 bg-white shadow-2xl sm:max-h-[88vh] sm:rounded-[28px]"
          >
            <div className="relative h-52 w-full shrink-0 overflow-hidden bg-gradient-to-br from-blue-600 to-cyan-500 sm:h-60">
              {item.image ? (
                <motion.img
                  layoutId={
                    prefersReducedMotion
                      ? undefined
                      : DECK_ACTIVE_HERO_LAYOUT_ID
                  }
                  layout
                  transition={
                    prefersReducedMotion ? { duration: 0 } : DECK_SPRING
                  }
                  src={item.image}
                  alt=""
                  className="h-full w-full object-cover object-center"
                />
              ) : null}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent"
                aria-hidden
              />
              <span className="absolute left-4 top-4 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                {item.badge}
              </span>
              <button
                type="button"
                data-testid="catalog-item-detail-close"
                onClick={onClose}
                aria-label="Fechar detalhes"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/40 text-white transition hover:bg-black/55"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 flex-col overflow-y-auto">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { ...SHEET_SPRING, delay: 0.05 }
                }
                className="space-y-3 px-5 pb-4 pt-4"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-blue-600" />
                    {item.location}
                  </span>
                  <span className="flex items-center gap-1 font-bold text-slate-700">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {item.rating}
                  </span>
                </div>

                <h2
                  id="catalog-detail-title"
                  className="text-xl font-extrabold leading-snug text-slate-900"
                >
                  {item.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  {bodyCopy}
                </p>

                {item.ghostBenefit?.copy ? (
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    {item.ghostBenefit.copy}
                  </p>
                ) : null}

                {isVipLocked && item.gamification && requiredPts > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2.5">
                    <p className="flex items-center gap-1 text-xs font-bold text-amber-900">
                      <Crown className="h-3.5 w-3.5 text-amber-600" />
                      {userPoints}/{requiredPts} pts · {progressPct}% para
                      desbloquear
                    </p>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-200/80">
                      <motion.div
                        initial={false}
                        animate={{ width: `${progressPct}%` }}
                        transition={DECK_SPRING}
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-amber-800/90">
                      {item.gamification.unlockHint}
                    </p>
                  </div>
                ) : null}
              </motion.div>
            </div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { ...SHEET_SPRING, delay: 0.08 }
              }
              className="flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-4"
            >
              <div className="min-w-0">
                {item.originalPrice > item.price ? (
                  <span className="block text-xs text-slate-400 line-through">
                    De R$ {item.originalPrice}
                  </span>
                ) : null}
                <span
                  data-testid={`detail-price-${item.id}`}
                  className="text-2xl font-black text-slate-900"
                >
                  R$ {item.price}
                  <span className="text-sm font-semibold text-slate-500">
                    {item.priceSuffix ?? ",00"}
                  </span>
                </span>
              </div>

              {isVipLocked ? (
                <motion.button
                  type="button"
                  data-testid={`detail-conquer-${item.id}`}
                  whileTap={
                    prefersReducedMotion ? undefined : { scale: 0.96 }
                  }
                  transition={BUTTON_TAP_SPRING}
                  onClick={onConquer}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-900 shadow-sm"
                >
                  <Lock className="h-4 w-4" />
                  Conquistar
                </motion.button>
              ) : qty <= 0 ? (
                <motion.button
                  type="button"
                  data-testid={`detail-add-${item.id}`}
                  whileTap={
                    prefersReducedMotion ? undefined : { scale: 0.96 }
                  }
                  transition={BUTTON_TAP_SPRING}
                  onClick={onAdd}
                  className="shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  {addButtonLabel}
                </motion.button>
              ) : (
                <div
                  data-testid={`detail-stepper-${item.id}`}
                  className="flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-2.5 py-2 text-white shadow-sm"
                >
                  <button
                    type="button"
                    data-testid={`detail-dec-${item.id}`}
                    aria-label="Diminuir quantidade"
                    onClick={() => onStep(-1)}
                    className="rounded-md p-0.5 hover:bg-blue-700"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    data-testid={`detail-qty-${item.id}`}
                    className="min-w-[20px] text-center text-sm font-bold"
                  >
                    {qty}
                  </span>
                  <button
                    type="button"
                    data-testid={`detail-inc-${item.id}`}
                    aria-label="Aumentar quantidade"
                    onClick={() => onStep(1)}
                    className="rounded-md p-0.5 hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}