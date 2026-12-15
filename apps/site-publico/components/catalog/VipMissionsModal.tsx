"use client"

import React, { useState, useMemo } from "react"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import {
  Crown,
  Sparkles,
  CheckCircle2,
  Circle,
  X,
  Share2,
  UserPlus,
  ShoppingBag,
  Unlock,
  Gift,
} from "lucide-react"
import type { CatalogItem } from "./types"
import {
  DECK_SPRING,
  SHEET_BACKDROP,
  SHEET_SPRING,
} from "./catalog-motion"

export interface VipMission {
  id: string
  title: string
  description: string
  points: number
  icon: "account" | "share" | "combo" | "calendar"
  actionLabel: string
}

export const DEFAULT_VIP_MISSIONS: VipMission[] = [
  {
    id: "mission-profile",
    title: "Ativar Passe Viajante RSV360",
    description:
      "Confirme seu perfil rápido de viajante para Caldas Novas e Rio Quente.",
    points: 200,
    icon: "account",
    actionLabel: "Ativar agora",
  },
  {
    id: "mission-share",
    title: "Compartilhar roteiro no WhatsApp",
    description:
      "Envie os parques selecionados para alguém da sua viagem ou família.",
    points: 250,
    icon: "share",
    actionLabel: "Compartilhar",
  },
  {
    id: "mission-combo",
    title: "Simular ou incluir 1 Combo de Parques",
    description: "Combine parques no seu roteiro para somar bônus VIP.",
    points: 350,
    icon: "combo",
    actionLabel: "Completar missão",
  },
  {
    id: "mission-date",
    title: "Definir janela de viagem",
    description: "Marque o período previsto para sua visita às águas termais.",
    points: 150,
    icon: "calendar",
    actionLabel: "Confirmar",
  },
]

interface VipMissionsModalProps {
  lockedItem: CatalogItem | null
  basePoints: number
  completedMissionIds?: string[]
  onCompleteMission?: (mission: VipMission, earnedPoints: number) => void
  onUnlockAndAdd?: (item: CatalogItem) => void
  onClose: () => void
}

export function VipMissionsModal({
  lockedItem,
  basePoints,
  completedMissionIds,
  onCompleteMission,
  onUnlockAndAdd,
  onClose,
}: VipMissionsModalProps) {
  const prefersReducedMotion = useReducedMotion()
  const [localCompleted, setLocalCompleted] = useState<string[]>([])
  const [justEarned, setJustEarned] = useState<number | null>(null)

  const completedSet = useMemo(() => {
    return new Set([...(completedMissionIds ?? []), ...localCompleted])
  }, [completedMissionIds, localCompleted])

  const missionBonusPoints = useMemo(() => {
    return DEFAULT_VIP_MISSIONS.reduce(
      (sum, m) => (completedSet.has(m.id) ? sum + m.points : sum),
      0,
    )
  }, [completedSet])

  const sessionPoints = useMemo(() => {
    return DEFAULT_VIP_MISSIONS.reduce(
      (sum, m) => (localCompleted.includes(m.id) ? sum + m.points : sum),
      0,
    )
  }, [localCompleted])

  const currentPoints = basePoints + sessionPoints
  const requiredPoints = lockedItem?.gamification?.requiredPoints ?? 500
  const isUnlocked = currentPoints >= requiredPoints
  const progressPercent = Math.min(
    100,
    Math.round((currentPoints / Math.max(1, requiredPoints)) * 100),
  )

  const handleComplete = (mission: VipMission) => {
    if (completedSet.has(mission.id)) return

    if (mission.icon === "share" && typeof navigator !== "undefined") {
      const shareText =
        "Confira os parques de Caldas Novas e Rio Quente no Reservei Viagens."
      if (navigator.share) {
        navigator.share({ title: "Reservei Viagens", text: shareText }).catch(
          () => {},
        )
      }
    }

    setLocalCompleted((prev) => [...prev, mission.id])
    setJustEarned(mission.points)
    onCompleteMission?.(mission, mission.points)

    window.setTimeout(() => {
      setJustEarned((curr) => (curr === mission.points ? null : curr))
    }, 1800)
  }

  const renderIcon = (icon: VipMission["icon"]) => {
    switch (icon) {
      case "account":
        return <UserPlus className="h-4 w-4 text-amber-400" />
      case "share":
        return <Share2 className="h-4 w-4 text-amber-400" />
      case "combo":
        return <ShoppingBag className="h-4 w-4 text-amber-400" />
      case "calendar":
        return <Gift className="h-4 w-4 text-amber-400" />
    }
  }

  return (
    <AnimatePresence>
      {lockedItem && (
        <motion.div
          data-testid="vip-missions-modal"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, backdropFilter: "blur(0px)" }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 1, backdropFilter: "blur(12px)" }
          }
          exit={{ opacity: 0 }}
          transition={
            prefersReducedMotion ? { duration: 0 } : SHEET_BACKDROP
          }
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 sm:items-center sm:p-4"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: "38%", scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: "28%", scale: 0.98 }
            }
            transition={prefersReducedMotion ? { duration: 0 } : SHEET_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-amber-400/30 bg-slate-900 text-white shadow-2xl sm:rounded-[28px]"
          >
            <div className="relative border-b border-white/10 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-5">
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar missões VIP"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300 transition hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Crown className="h-3.5 w-3.5 text-amber-400" />
                <span>{lockedItem.gamification?.tierLabel ?? "Clube VIP RSV"}</span>
              </div>

              <h3 className="mt-2.5 pr-8 text-xl font-extrabold leading-snug text-white">
                Conquiste o acesso: {lockedItem.title}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {lockedItem.gamification?.unlockHint ??
                  "Complete missões rápidas para acumular pontos RSV."}
              </p>

              <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/70 p-3.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-amber-300">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    Pontos RSV: {currentPoints} / {requiredPoints}
                  </span>
                  <span className="text-slate-300">{progressPercent}%</span>
                </div>

                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <motion.div
                    initial={false}
                    animate={{ width: `${progressPercent}%` }}
                    transition={DECK_SPRING}
                    className={`h-full rounded-full ${
                      isUnlocked
                        ? "bg-gradient-to-r from-emerald-400 to-emerald-500"
                        : "bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300"
                    }`}
                  />
                </div>

                <motion.p
                  key={missionBonusPoints}
                  className="mt-2 text-[11px] text-slate-400"
                >
                  {isUnlocked
                    ? "Benefício liberado! Você já pode adicionar ao carrinho."
                    : `Faltam ${Math.max(0, requiredPoints - currentPoints)} pts para desbloquear`}
                </motion.p>

                <AnimatePresence>
                  {justEarned !== null && (
                    <motion.span
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="mt-1 block text-xs font-extrabold text-emerald-400"
                    >
                      +{justEarned} pts!
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Missões disponíveis
              </p>

              {DEFAULT_VIP_MISSIONS.map((mission, missionIndex) => {
                const done = completedSet.has(mission.id)

                return (
                  <motion.div
                    key={mission.id}
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: 12 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : {
                            ...SHEET_SPRING,
                            delay: 0.06 + missionIndex * 0.05,
                          }
                    }
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      done
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : "border-white/10 bg-white/[0.03] hover:border-amber-400/40"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-800">
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          renderIcon(mission.icon)
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-white">
                            {mission.title}
                          </h4>
                          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                            +{mission.points} pts
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {mission.description}
                        </p>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      disabled={done}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => handleComplete(mission)}
                      className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        done
                          ? "cursor-default bg-emerald-500/20 text-emerald-300"
                          : "cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300"
                      }`}
                    >
                      {done ? "Concluída" : mission.actionLabel}
                    </motion.button>
                  </motion.div>
                )
              })}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-slate-950/80 px-5 py-4">
              <div>
                <span className="block text-[11px] text-slate-400">
                  Preço exclusivo VIP
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs text-slate-500 line-through">
                    R$ {lockedItem.originalPrice},00
                  </span>
                  <span className="text-xl font-black text-amber-400">
                    R$ {lockedItem.price},00
                  </span>
                </div>
              </div>

              <motion.button
                type="button"
                data-testid="vip-unlock-add-btn"
                disabled={!isUnlocked}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  if (!isUnlocked || !lockedItem) return
                  onUnlockAndAdd?.(lockedItem)
                  onClose()
                }}
                className={`flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold transition ${
                  isUnlocked
                    ? "cursor-pointer bg-emerald-500 text-slate-950 shadow-lg hover:bg-emerald-400"
                    : "cursor-not-allowed bg-slate-800 text-slate-500"
                }`}
              >
                {isUnlocked ? (
                  <>
                    <Unlock className="h-4 w-4" />
                    <span>Adicionar ao carrinho</span>
                  </>
                ) : (
                  <>
                    <Circle className="h-4 w-4" />
                    <span>Complete as missões</span>
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}