import React from "react"
import "@testing-library/jest-dom"
import { render, screen, act } from "@testing-library/react"
import { GhostOfferBadge } from "../GhostOfferBadge"

describe("GhostOfferBadge", () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it("aparece após delay e some após janela configurada", () => {
    render(
      <GhostOfferBadge
        benefitText="Economize R$ 31"
        isActive
        isHovered={false}
        forceTriggerCount={0}
      />,
    )

    expect(screen.queryByTestId("ghost-offer-badge")).toBeNull()

    act(() => {
      jest.advanceTimersByTime(650)
    })
    expect(screen.getByTestId("ghost-offer-badge")).toHaveTextContent(
      "Economize R$ 31",
    )

    act(() => {
      jest.advanceTimersByTime(3000)
    })
    expect(screen.queryByTestId("ghost-offer-badge")).toBeNull()
  })

  it("reativa com hover", () => {
    const { rerender } = render(
      <GhostOfferBadge
        benefitText="Últimos ingressos do lote"
        isActive={false}
        isHovered={false}
        forceTriggerCount={0}
      />,
    )

    expect(screen.queryByTestId("ghost-offer-badge")).toBeNull()

    rerender(
      <GhostOfferBadge
        benefitText="Últimos ingressos do lote"
        isActive={false}
        isHovered
        forceTriggerCount={0}
      />,
    )

    expect(screen.getByTestId("ghost-offer-badge")).toHaveTextContent(
      "Últimos ingressos do lote",
    )
  })
})