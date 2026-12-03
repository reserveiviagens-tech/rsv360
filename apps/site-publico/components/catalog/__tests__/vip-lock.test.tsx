import React, { useState } from "react"
import "@testing-library/jest-dom"
import { render, screen, fireEvent } from "@testing-library/react"
import { CatalogDeck3D } from "../CatalogDeck3D"
import { VipMissionsModal } from "../VipMissionsModal"
import type { CatalogItem } from "../types"
import {
  VIP_POINTS_STORAGE_KEY,
  readVipPointsFromStorage,
  writeVipPointsToStorage,
} from "@/lib/ingressos/vip-points-persistence"
import { isCatalogItemPurchasable } from "@/hooks/useIngressosVipPoints"

const VIP_ITEM: CatalogItem = {
  id: "sunset-edition",
  domain: "ingresso",
  tabId: "parques-vip",
  title: "Ingresso VIP — Sunset Edition",
  location: "Rio Quente - GO",
  subtitle: "Tarde/Noite • Acesso prioritário",
  badge: "-24% OFF • VIP",
  rating: "4.98",
  originalPrice: 420,
  price: 320,
  image: "",
  gamification: {
    requiredPoints: 500,
    tierLabel: "Clube VIP",
    unlockHint: "Acumule 500 pts RSV para liberar",
  },
}

function VipTestHarness({
  initialPoints = 0,
  onSetQty,
}: {
  initialPoints?: number
  onSetQty: (id: string, qty: number) => void
}) {
  const [points, setPoints] = useState(initialPoints)
  const [lockedItem, setLockedItem] = useState<CatalogItem | null>(null)
  const [quantities, setQuantities] = useState<Record<string, number>>({})

  const handleQtyChange = (item: CatalogItem, nextQty: number) => {
    if (nextQty > 0 && !isCatalogItemPurchasable(item, points)) {
      setLockedItem(item)
      return
    }
    setQuantities((prev) => ({ ...prev, [item.id]: nextQty }))
    onSetQty(item.id, nextQty)
  }

  return (
    <>
      <CatalogDeck3D
        sectionTitle="Ingressos Disponíveis"
        items={[VIP_ITEM]}
        quantities={quantities}
        onQuantityChange={handleQtyChange}
        userPoints={points}
        isItemPurchasable={(item) => isCatalogItemPurchasable(item, points)}
        onLockedVipClick={(item) => setLockedItem(item)}
      />
      <VipMissionsModal
        lockedItem={lockedItem}
        basePoints={points}
        onCompleteMission={(_, earned) => setPoints((p) => p + earned)}
        onUnlockAndAdd={(item) => {
          if (!isCatalogItemPurchasable(item, points)) return
          const next = (quantities[item.id] || 0) + 1
          setQuantities((prev) => ({ ...prev, [item.id]: next }))
          onSetQty(item.id, next)
        }}
        onClose={() => setLockedItem(null)}
      />
    </>
  )
}

describe("Bloqueio VIP e persistência de pontos", () => {
  beforeEach(() => {
    window.localStorage.clear()
    Object.defineProperty(window.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    })
  })

  it("persiste e lê pontos VIP no localStorage sob rsv360_vip_points_v1", () => {
    writeVipPointsToStorage({
      points: 450,
      completedMissionIds: ["mission-profile", "mission-share"],
    })

    expect(window.localStorage.getItem(VIP_POINTS_STORAGE_KEY)).toBeTruthy()
    expect(readVipPointsFromStorage()).toEqual({
      points: 450,
      completedMissionIds: ["mission-profile", "mission-share"],
    })
  })

  it("isCatalogItemPurchasable bloqueia VIP sem pontos suficientes", () => {
    expect(isCatalogItemPurchasable(VIP_ITEM, 0)).toBe(false)
    expect(isCatalogItemPurchasable(VIP_ITEM, 499)).toBe(false)
    expect(isCatalogItemPurchasable(VIP_ITEM, 500)).toBe(true)
  })

  it("bloqueia setQty quando pontos são insuficientes e libera após missões", () => {
    const setQtySpy = jest.fn()
    render(<VipTestHarness initialPoints={0} onSetQty={setQtySpy} />)

    const conquerBtn = screen.getByRole("button", { name: /conquistar/i })
    expect(conquerBtn).toBeInTheDocument()
    expect(screen.queryByTestId("deck-add-sunset-edition")).toBeNull()
    expect(setQtySpy).not.toHaveBeenCalled()

    fireEvent.click(conquerBtn)

    fireEvent.click(screen.getByRole("button", { name: /ativar agora/i }))
    fireEvent.click(screen.getByRole("button", { name: /^compartilhar$/i }))
    expect(setQtySpy).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: /completar missão/i }))

    const addToCartBtn = screen.getByRole("button", {
      name: /adicionar ao carrinho/i,
    })
    fireEvent.click(addToCartBtn)

    expect(setQtySpy).toHaveBeenCalledTimes(1)
    expect(setQtySpy).toHaveBeenCalledWith("sunset-edition", 1)
  })
})