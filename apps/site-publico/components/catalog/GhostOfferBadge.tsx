"use client"

import React, { useState, useEffect } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import { Sparkles } from "lucide-react"
import {
  GHOST_BADGE_SPRING,
  GHOST_BADGE_TIMING,
} from "./catalog-motion"

interface GhostOfferBadgeProps {
  benefitText?: string
  isActive: boolean
  isHovered: boolean
  forceTriggerCount?: number
}

export function GhostOfferBadge({
  benefitText,
  isActive,
  isHovered,
  forceTriggerCount = 0,
}: GhostOfferBadgeProps) {
  const prefersReducedMotion = useReducedMotion()
  const [autoPeek, setAutoPeek] = useState(false)

  useEffect(() => {
    if (!benefitText || prefersReducedMotion) {
      setAutoPeek(false)
      return
    }

    if (!isActive && forceTriggerCount === 0) {
      setAutoPeek(false)
      return
    }

    const fromClick = forceTriggerCount > 0
    const showDelay = fromClick
      ? GHOST_BADGE_TIMING.clickShowDelayMs
      : GHOST_BADGE_TIMING.autoShowDelayMs
    const hideDelay = fromClick
      ? GHOST_BADGE_TIMING.clickHideAfterMs
      : GHOST_BADGE_TIMING.autoHideAfterMs

    const showTimer = window.setTimeout(() => {
      setAutoPeek(true)
    }, showDelay)

    const hideTimer = window.setTimeout(() => {
      setAutoPeek(false)
    }, hideDelay)

    return () => {
      window.clearTimeout(showTimer)
      window.clearTimeout(hideTimer)
    }
  }, [benefitText, isActive, forceTriggerCount, prefersReducedMotion])

  if (!benefitText || prefersReducedMotion) {
    return null
  }

  const shouldShow = isHovered || autoPeek

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.div
          data-testid="ghost-offer-badge"
          initial={{ opacity: 0, y: 8, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.94 }}
          transition={GHOST_BADGE_SPRING}
          className="pointer-events-none absolute bottom-2.5 left-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-900/80 px-3 py-1 text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur-md"
        >
          <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
          <span>{benefitText}</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}