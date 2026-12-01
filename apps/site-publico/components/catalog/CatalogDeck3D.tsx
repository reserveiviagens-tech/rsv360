"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import { motion, AnimatePresence, PanInfo, useReducedMotion } from "framer-motion"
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
import { DECK_SPRING, HEART_SPRING } from "./catalog-motion"
import { GhostOfferBadge } from "./GhostOfferBadge"

interface CatalogDeck3DProps {
  sectionTitle: string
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

  const activeTabConfig = enabledTabs.find((t) => t.id === activeTabId)

  useEffect(() => {
    if (visibleItems.length === 0) return
    if (activeIndex >= visibleItems.length) {
      setActiveIndex(Math.min(1, visibleItems.length - 1))
    }
  }, [visibleItems.length, activeIndex])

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

  const isDesktop = stageWidth >= 640
  const cardWidth = isDesktop
    ? Math.min(272, Math.max(220, Math.floor(stageWidth * 0.34)))
    : Math.min(280, Math.max(230, stageWidth - 88))
  const lateralStep = isDesktop
    ? Math.min(225, Math.max(155, Math.floor((stageWidth - cardWidth) * 0.44)))
    : 64

  const goTo = (index: number) => {
    const clamped = Math.max(0, Math.min(visibleItems.length - 1, index))
    setActiveIndex(clamped)
  }

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x < -55 || info.velocity.x < -300) {
      goTo(activeIndex + 1)
    } else if (info.offset.x > 55 || info.velocity.x > 300) {
      goTo(activeIndex - 1)
    }
  }

  const triggerBadge = (itemId: string) => {
    setBadgeTriggerCount((prev) => ({
      ...prev,
      [itemId]: (prev[itemId] || 0) + 1,
    }))
  }

  const handleStep = (
    e: React.MouseEvent,
    item: CatalogItem,
    delta: number,
  ) => {
    e.stopPropagation()
    const locked = isItemPurchasable ? !isItemPurchasable(item) : false
    if (locked) {
      onLockedVipClick?.(item)
      return
    }

    const currentQty = quantities[item.id] || 0
    const nextQty = Math.max(0, currentQty + delta)
    onQuantityChange(item, nextQty)
    triggerBadge(item.id)
  }

  return (
    <div data-testid="catalog-deck-3d" className="w-full select-none py-2">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {sectionTitle}
          </h2>
          <p className="text-xs text-slate-500">
            Mostrando {visibleItems.length > 0 ? activeIndex + 1 : 0} de{" "}
            {visibleItems.length} opções
          </p>
        </div>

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
                        prefersReducedMotion ? { duration: 0 } : DECK_SPRING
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

        <div className="hidden items-center gap-2 sm:flex">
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

      <div
        ref={stageRef}
        className="relative mx-auto flex h-[395px] w-full items-center justify-center overflow-hidden [perspective:1200px]"
      >
        <motion.div
          drag={prefersReducedMotion ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.14}
          onDragEnd={handleDragEnd}
          className="relative flex h-full w-full cursor-grab items-center justify-center active:cursor-grabbing"
        >
          <AnimatePresence mode="popLayout">
            {visibleItems.map((item, index) => {
              const dist = index - activeIndex
              const absDist = Math.abs(dist)
              if (absDist > 1) return null

              const isActive = dist === 0
              const isFav = !!favorites[item.id]
              const qty = quantities[item.id] || 0
              const isVipLocked = isItemPurchasable
                ? !isItemPurchasable(item)
                : false

              const xOffset = dist * lateralStep
              const scale = prefersReducedMotion
                ? 1
                : isActive
                  ? 1
                  : isDesktop
                    ? 0.89
                    : 0.86
              const rotateY = prefersReducedMotion
                ? 0
                : dist * (isDesktop ? -9 : -7)
              const opacity = isActive ? 1 : isDesktop ? 0.94 : 0.6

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
                    width: cardWidth,
                    zIndex: isActive ? 30 : 20 - absDist,
                  }}
                  onClick={() => {
                    if (!isActive) goTo(index)
                  }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  initial={{ opacity: 0, scale: 0.86, x: xOffset }}
                  animate={{
                    x: xOffset,
                    scale,
                    rotateY,
                    opacity,
                  }}
                  exit={{ opacity: 0, scale: 0.86 }}
                  transition={
                    prefersReducedMotion ? { duration: 0 } : DECK_SPRING
                  }
                  className={`absolute flex h-[370px] flex-col overflow-hidden rounded-[24px] border bg-white transition-shadow ${
                    isActive
                      ? "border-blue-300 shadow-2xl shadow-blue-900/15"
                      : "cursor-pointer border-slate-200 shadow-md hover:border-blue-200"
                  }`}
                >
                  <div className="relative h-44 w-full shrink-0 overflow-hidden bg-gradient-to-br from-blue-600 to-cyan-500">
                    {item.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image}
                        alt={item.title}
                        draggable={false}
                        onError={(e) => {
                          e.currentTarget.style.display = "none"
                        }}
                        className="h-full w-full object-cover"
                      />
                    )}

                    <span className="absolute left-3 top-3 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                      {item.badge}
                    </span>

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
                      className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/25 text-white ${
                        isActive ? "backdrop-blur-md" : ""
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isFav ? "fill-rose-500 text-rose-500" : "text-white"
                        }`}
                      />
                    </motion.button>

                    <GhostOfferBadge
                      benefitText={item.ghostBenefit?.copy}
                      isActive={isActive}
                      isHovered={hoveredId === item.id}
                      forceTriggerCount={badgeTriggerCount[item.id] || 0}
                    />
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
                        <span
                          data-testid={`deck-price-${item.id}`}
                          className="text-lg font-black text-slate-900"
                        >
                          R$ {item.price}
                          <span className="text-xs font-semibold text-slate-500">
                            {item.priceSuffix ?? ",00"}
                          </span>
                        </span>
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
                      ) : qty === 0 ? (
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
      </div>

      <div className="mt-2 flex justify-center gap-1.5">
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
    </div>
  )
}