"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import {
  motion,
  AnimatePresence,
  PanInfo,
  useReducedMotion,
  LayoutGroup,
  type Transition,
} from "framer-motion"
import {
  Heart,
  Star,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Info,
  Lock,
  Crown,
} from "lucide-react"
import type { CatalogItem, CatalogTabConfig } from "./types"
import {
  computeCardTransform,
  computeDeckMetrics,
  maxVisibleDistance,
  RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH,
} from "./catalog-deck-layout"
import {
  CARD_CROSSFADE,
  DECK_ACTIVE_HERO_LAYOUT_ID,
  DECK_DRAG,
  DECK_SPRING,
  HEART_SPRING,
  SHEET_BACKDROP,
  TAB_SPRING,
} from "./catalog-motion"
import { CatalogItemDetailSheet } from "./CatalogItemDetailSheet"
import { GhostOfferBadge } from "./GhostOfferBadge"

// Spring específica do deck — não afeta outros componentes
const DECK_SPRING_SPECIFIC: Transition = {
  type: "spring",
  stiffness: 150,
  damping: 23,
  mass: 0.9,
}

// Transição local curta e suave para movimento reduzido (~0,22s), mantendo profundidade e rotação rasa
const DECK_REDUCED_MOTION_TRANSITION: Transition = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1],
}

interface CatalogDeck3DProps {
  sectionTitle: string
  /** Legenda do mockup (Gemini) — canto superior direito do bloco de ingressos */
  deckSubtitle?: string
  items: CatalogItem[]
  tabs?: CatalogTabConfig[]
  quantities: Record<string, number>
  onQuantityChange: (item: CatalogItem, nextQuantity: number) => void
  addButtonLabel?: string
  userPoints?: number
  isItemPurchasable?: (item: CatalogItem) => boolean
  onLockedVipClick?: (item: CatalogItem) => void
}

export function CatalogDeck3D({
  sectionTitle,
  deckSubtitle = "Carrossel interativo Open Deck",
  items,
  tabs = [],
  quantities,
  onQuantityChange,
  addButtonLabel = "+ Adicionar",
  userPoints = 0,
  isItemPurchasable,
  onLockedVipClick,
}: CatalogDeck3DProps) {
  const prefersReducedMotion = useReducedMotion()
  const stageRef = useRef<HTMLDivElement | null>(null)

  const enabledTabs = useMemo(
    () => tabs.filter((t) => t.enabled !== false),
    [tabs],
  )

  const [activeTabId, setActiveTabId] = useState<string>(
    enabledTabs[0]?.id ?? "all",
  )
  const [activeIndex, setActiveIndex] = useState(1)
  const [stageWidth, setStageWidth] = useState(720)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [badgeTriggerCount, setBadgeTriggerCount] = useState<
    Record<string, number>
  >({})
  const [favorites, setFavorites] = useState<Record<string, boolean>>({})
  const [detailItemId, setDetailItemId] = useState<string | null>(null)

  useEffect(() => {
    if (
      enabledTabs.length > 0 &&
      !enabledTabs.some((t) => t.id === activeTabId)
    ) {
      setActiveTabId(enabledTabs[0].id)
      setActiveIndex(1)
    }
  }, [enabledTabs, activeTabId])

  const visibleItems = useMemo(() => {
    if (enabledTabs.length === 0) return items
    return items.filter((item) => item.tabId === activeTabId)
  }, [items, enabledTabs, activeTabId])

  const detailItem = useMemo(
    () =>
      detailItemId
        ? (visibleItems.find((i) => i.id === detailItemId) ?? null)
        : null,
    [detailItemId, visibleItems],
  )

  const activeTabConfig = enabledTabs.find((t) => t.id === activeTabId)

  useEffect(() => {
    if (visibleItems.length === 0) return
    if (activeIndex >= visibleItems.length) {
      setActiveIndex(Math.min(1, visibleItems.length - 1))
    }
  }, [visibleItems.length, activeIndex])

  useEffect(() => {
    if (
      detailItemId &&
      !visibleItems.some((item) => item.id === detailItemId)
    ) {
      setDetailItemId(null)
    }
  }, [visibleItems, detailItemId])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const updateWidth = () => {
      setStageWidth(el.clientWidth || window.innerWidth)
    }
    updateWidth()

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateWidth)
      observer.observe(el)
      return () => observer.disconnect()
    }

    window.addEventListener("resize", updateWidth)
    return () => window.removeEventListener("resize", updateWidth)
  }, [])

  const metrics = useMemo(
    () =>
      computeDeckMetrics(stageWidth, {
        minCoverflowWidth: RSV_DECK_COVERFLOW_MIN_STAGE_WIDTH,
      }),
    [stageWidth],
  )
  const isLargeDesktop = stageWidth >= 1024
  const visibleRadius = maxVisibleDistance(metrics.mode)

  const goTo = (index: number) => {
    const clamped = Math.max(0, Math.min(visibleItems.length - 1, index))
    setActiveIndex(clamped)
  }

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (
      info.offset.x < -DECK_DRAG.offsetThresholdPx ||
      info.velocity.x < -DECK_DRAG.velocityThreshold
    ) {
      goTo(activeIndex + 1)
    } else if (
      info.offset.x > DECK_DRAG.offsetThresholdPx ||
      info.velocity.x > DECK_DRAG.velocityThreshold
    ) {
      goTo(activeIndex - 1)
    }
  }

  const triggerBadge = (itemId: string) => {
    setBadgeTriggerCount((prev) => ({
      ...prev,
      [itemId]: (prev[itemId] || 0) + 1,
    }))
  }

  const applyQuantityDelta = (item: CatalogItem, delta: number) => {
    const locked = isItemPurchasable ? !isItemPurchasable(item) : false
    if (locked) {
      onLockedVipClick?.(item)
      return
    }

    const currentQty = Math.max(0, Number(quantities[item.id]) || 0)
    const nextQty = Math.max(0, currentQty + delta)
    onQuantityChange(item, nextQty)
    triggerBadge(item.id)
  }

  const handleStep = (
    e: React.MouseEvent,
    item: CatalogItem,
    delta: number,
  ) => {
    e.stopPropagation()
    applyQuantityDelta(item, delta)
  }

  const openDetail = (item: CatalogItem) => {
    setDetailItemId(item.id)
  }

  return (
    <LayoutGroup id="ingressos-catalog-deck">
    <div
      data-testid="catalog-deck-3d"
      className="w-full select-none rounded-3xl border border-slate-200/80 bg-gradient-to-b from-slate-50 via-white to-slate-50 px-2 py-3 shadow-sm sm:px-3 sm:py-4 lg:px-4"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
            {sectionTitle}
          </h2>
          <p className="text-xs text-slate-500">
            {visibleItems.length > 0 ? activeIndex + 1 : 0} de{" "}
            {visibleItems.length} no deck
          </p>
        </div>
        {deckSubtitle ? (
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:text-right">
            {deckSubtitle}
          </p>
        ) : null}

        {enabledTabs.length > 1 && (
          <div
            role="tablist"
            className="inline-flex items-center self-start rounded-full border border-slate-200 bg-slate-100 p-1 sm:self-auto"
          >
            {enabledTabs.map((tab) => {
              const isSelected = tab.id === activeTabId
              const tabCount = items.filter((i) => i.tabId === tab.id).length

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveTabId(tab.id)
                    setActiveIndex(Math.min(1, Math.max(0, tabCount - 1)))
                  }}
                  className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    isSelected
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId={`tab-pill-${sectionTitle}`}
                      transition={
                        prefersReducedMotion ? { duration: 0 } : TAB_SPRING
                      }
                      className="absolute inset-0 rounded-full bg-blue-600 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {tabCount}
                  </span>
                </button>
              )
            })}
          </div>
        )}

      </div>

      <AnimatePresence>
        {activeTabConfig?.notice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mb-3 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>{activeTabConfig.notice}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        ref={stageRef}
        style={{ height: metrics.stageHeightPx, perspective: metrics.perspective }}
        animate={
          prefersReducedMotion
            ? {}
            : {
                filter: detailItemId ? "blur(5px)" : "blur(0px)",
                scale: detailItemId ? 0.985 : 1,
              }
        }
        transition={prefersReducedMotion ? { duration: 0 } : SHEET_BACKDROP}
        className="relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-2xl bg-slate-50/40 px-1 sm:px-2"
      >
          <motion.div
            drag={prefersReducedMotion ? false : "x"}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={DECK_DRAG.elastic}
            onDragEnd={handleDragEnd}
            className="relative flex h-full w-full cursor-grab items-center justify-center active:cursor-grabbing [transform-style:preserve-3d]"
          >
            <AnimatePresence mode="sync">
              {visibleItems.map((item, index) => {
              const dist = index - activeIndex
              const absDist = Math.abs(dist)
              if (absDist > visibleRadius) return null

              const isActive = dist === 0
              const transform = computeCardTransform(
                dist,
                metrics,
                !!prefersReducedMotion,
                isLargeDesktop,
              )
              const isFav = !!favorites[item.id]
              const qty = Math.max(0, Number(quantities[item.id]) || 0)
              const isVipLocked = isItemPurchasable
                ? !isItemPurchasable(item)
                : false

              const requiredPts = item.gamification?.requiredPoints ?? 0
              const progressPct =
                requiredPts > 0
                  ? Math.min(
                      100,
                      Math.round((userPoints / requiredPts) * 100),
                    )
                  : 100

              return (
                <motion.div
                  key={item.id}
                  data-testid={`deck-card-${item.id}`}
                  data-active={isActive ? "true" : "false"}
                  style={{
                    width: metrics.cardWidth,
                    height: metrics.cardHeightPx,
                    zIndex: isActive ? 30 : 20 - absDist,
                  }}
                  onClick={() => {
                    if (!isActive) goTo(index)
                  }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0, scale: transform.scale * 0.94 }
                      : {
                          opacity: 0,
                          scale: transform.scale * 0.9,
                          filter: "blur(6px)",
                          x: transform.x,
                          y: transform.y,
                        }
                  }
                  animate={{
                    x: transform.x,
                    y: transform.y,
                    scale: transform.scale,
                    rotateY: transform.rotateY,
                    opacity: transform.opacity,
                    z: transform.z,
                    filter: "blur(0px)",
                  }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0, scale: 0.9 }
                      : { opacity: 0, scale: 0.88, filter: "blur(5px)" }
                  }
                  transition={
                    prefersReducedMotion
                      ? DECK_REDUCED_MOTION_TRANSITION
                      : isActive
                        ? DECK_SPRING_SPECIFIC
                        : CARD_CROSSFADE
                  }
                  className={`absolute flex flex-col overflow-hidden rounded-[24px] border bg-white transition-shadow [backface-visibility:hidden] [transform-style:preserve-3d] ${
                    isActive
                      ? "border-blue-300 shadow-2xl shadow-blue-900/15"
                      : "pointer-events-auto cursor-pointer border-slate-200/80 shadow-md hover:border-blue-200"
                  }`}
                >
                  <div
                    className="relative w-full shrink-0 overflow-hidden bg-gradient-to-br from-blue-600 to-cyan-500"
                    style={{ height: metrics.imageHeightPx }}
                  >
                    {item.image && (
                      <motion.img
                        layoutId={
                          isActive &&
                          !prefersReducedMotion &&
                          detailItemId === null
                            ? DECK_ACTIVE_HERO_LAYOUT_ID
                            : undefined
                        }
                        layout
                        transition={
                          prefersReducedMotion
                            ? DECK_REDUCED_MOTION_TRANSITION
                            : DECK_SPRING_SPECIFIC
                        }
                        src={item.image}
                        alt={item.title}
                        draggable={false}
                        onError={(e) => {
                          e.currentTarget.style.display = "none"
                        }}
                        className="h-full w-full object-cover object-center"
                      />
                    )}

                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 via-black/20 to-transparent"
                      aria-hidden
                    />

                    <motion.span
                      layout="position"
                      key={`${item.id}-${item.badge}`}
                      initial={false}
                      animate={{ opacity: isActive ? 1 : 0.85, scale: 1 }}
                      transition={
                        prefersReducedMotion
                          ? DECK_REDUCED_MOTION_TRANSITION
                          : DECK_SPRING_SPECIFIC
                      }
                      className="absolute left-3 top-3 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
                    >
                      {item.badge}
                    </motion.span>

                    <motion.button
                      type="button"
                      whileTap={
                        prefersReducedMotion ? undefined : { scale: 0.75 }
                      }
                      transition={HEART_SPRING}
                      onClick={(e) => {
                        e.stopPropagation()
                        setFavorites((p) => ({ ...p, [item.id]: !p[item.id] }))
                        triggerBadge(item.id)
                      }}
                      aria-label={`Favoritar ${item.title}`}
                      className="absolute right-3 top-3 z-[2] flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/35 text-white"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isFav ? "fill-rose-500 text-rose-500" : "text-white"
                        }`}
                      />
                    </motion.button>

                    {isActive ? (
                      <GhostOfferBadge
                        benefitText={item.ghostBenefit?.copy}
                        isActive={isActive}
                        isHovered={hoveredId === item.id}
                        forceTriggerCount={badgeTriggerCount[item.id] || 0}
                      />
                    ) : null}

                    {isActive ? (
                      <button
                        type="button"
                        data-testid={`deck-open-detail-${item.id}`}
                        aria-label={`Ver detalhes de ${item.title}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail(item)
                        }}
                        className="absolute inset-0 z-[1] cursor-pointer rounded-t-[24px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                      />
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0 text-blue-600" />
                          {item.location}
                        </span>
                        <span className="flex items-center gap-0.5 font-bold text-slate-700">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {item.rating}
                        </span>
                      </div>

                      <h3 className="mt-1 truncate text-base font-extrabold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                        {item.subtitle}
                      </p>

                      {isVipLocked && item.gamification && requiredPts > 0 && (
                        <div className="mt-2.5 space-y-1">
                          <p className="flex items-center gap-1 text-[10px] font-bold text-amber-800">
                            <Crown className="h-3 w-3 text-amber-500" />
                            {userPoints}/{requiredPts} pts ({progressPct}%)
                          </p>
                          <div
                            className="h-1.5 w-full overflow-hidden rounded-full bg-amber-100"
                            role="progressbar"
                            aria-valuenow={progressPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Progresso VIP ${progressPct}%`}
                          >
                            <motion.div
                              initial={false}
                              animate={{ width: `${progressPct}%` }}
                              transition={DECK_SPRING}
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-end justify-between border-t border-slate-100 pt-3">
                      <div>
                        {item.originalPrice > item.price && (
                          <span className="block text-[11px] text-slate-400 line-through">
                            De R$ {item.originalPrice}
                          </span>
                        )}
                        <motion.span
                          layout="position"
                          data-testid={`deck-price-${item.id}`}
                          initial={false}
                          animate={{
                            opacity: isActive ? 1 : 0.75,
                            y: isActive ? 0 : 2,
                          }}
                          transition={
                            prefersReducedMotion
                              ? DECK_REDUCED_MOTION_TRANSITION
                              : DECK_SPRING_SPECIFIC
                          }
                          className="block text-lg font-black text-slate-900"
                        >
                          R$ {item.price}
                          <span className="text-xs font-semibold text-slate-500">
                            {item.priceSuffix ?? ",00"}
                          </span>
                        </motion.span>
                      </div>

                      {isVipLocked ? (
                        <motion.button
                          type="button"
                          data-testid={`deck-conquer-${item.id}`}
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.94 }
                          }
                          onClick={(e) => {
                            e.stopPropagation()
                            onLockedVipClick?.(item)
                          }}
                          className="flex items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3 py-2 text-xs font-extrabold text-slate-900 shadow-sm hover:from-amber-300 hover:to-amber-400"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>Conquistar</span>
                        </motion.button>
                      ) : qty <= 0 ? (
                        <motion.button
                          type="button"
                          data-testid={`deck-add-${item.id}`}
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.92 }
                          }
                          onClick={(e) => handleStep(e, item, 1)}
                          className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                        >
                          {addButtonLabel}
                        </motion.button>
                      ) : (
                        <div
                          data-testid={`deck-stepper-${item.id}`}
                          className="flex items-center gap-2 rounded-xl bg-blue-600 px-2 py-1.5 text-white shadow-sm"
                        >
                          <button
                            type="button"
                            data-testid={`deck-dec-${item.id}`}
                            aria-label={`Diminuir ${item.title}`}
                            onClick={(e) => handleStep(e, item, -1)}
                            className="rounded-md p-0.5 hover:bg-blue-700"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span
                            data-testid={`deck-qty-${item.id}`}
                            className="min-w-[16px] text-center text-xs font-bold"
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            data-testid={`deck-inc-${item.id}`}
                            aria-label={`Aumentar ${item.title}`}
                            onClick={(e) => handleStep(e, item, 1)}
                            className="rounded-md p-0.5 hover:bg-blue-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )
              })}
            </AnimatePresence>
          </motion.div>
      </motion.div>

      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          data-testid="deck-prev-btn"
          onClick={() => goTo(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-blue-400 hover:text-blue-600 disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5">
          {visibleItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              data-testid={`deck-dot-${idx}`}
              onClick={() => goTo(idx)}
              aria-label={item.title}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === activeIndex ? "w-7 bg-blue-600" : "w-2 bg-slate-300"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          data-testid="deck-next-btn"
          onClick={() => goTo(activeIndex + 1)}
          disabled={activeIndex >= visibleItems.length - 1}
          aria-label="Próximo"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-blue-400 hover:text-blue-600 disabled:opacity-35"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>

    <CatalogItemDetailSheet
      item={detailItem}
      open={detailItem !== null}
      onClose={() => setDetailItemId(null)}
      quantity={
        detailItem
          ? Math.max(0, Number(quantities[detailItem.id]) || 0)
          : 0
      }
      addButtonLabel={addButtonLabel}
      userPoints={userPoints}
      isVipLocked={
        detailItem && isItemPurchasable
          ? !isItemPurchasable(detailItem)
          : false
      }
      onAdd={() => detailItem && applyQuantityDelta(detailItem, 1)}
      onStep={(delta) => detailItem && applyQuantityDelta(detailItem, delta)}
      onConquer={() => {
        if (!detailItem) return
        setDetailItemId(null)
        onLockedVipClick?.(detailItem)
      }}
    />
    </LayoutGroup>
  )
}