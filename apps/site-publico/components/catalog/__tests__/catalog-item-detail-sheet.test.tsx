import "@testing-library/jest-dom"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CatalogItemDetailSheet } from "../CatalogItemDetailSheet"
import type { CatalogItem } from "../types"

const sampleItem: CatalogItem = {
  id: "hot-park",
  domain: "ingresso",
  tabId: "parques-vip",
  title: "Hot Park",
  location: "Rio Quente - GO",
  subtitle: "Dia inteiro",
  description: "Descrição completa do parque.",
  badge: "-14% OFF",
  rating: "4.9",
  originalPrice: 220,
  price: 189,
  image: "https://example.com/hot-park.jpg",
}

describe("CatalogItemDetailSheet", () => {
  it("não renderiza conteúdo quando fechado", () => {
    render(
      <CatalogItemDetailSheet
        item={sampleItem}
        open={false}
        onClose={() => {}}
        quantity={0}
        addButtonLabel="+ Adicionar"
        userPoints={0}
        isVipLocked={false}
        onAdd={() => {}}
        onStep={() => {}}
        onConquer={() => {}}
      />,
    )
    expect(screen.queryByTestId("catalog-item-detail-sheet")).not.toBeInTheDocument()
  })

  it("exibe detalhes e fecha pelo botão", async () => {
    const user = userEvent.setup()
    const onClose = jest.fn()
    render(
      <CatalogItemDetailSheet
        item={sampleItem}
        open
        onClose={onClose}
        quantity={0}
        addButtonLabel="+ Adicionar"
        userPoints={0}
        isVipLocked={false}
        onAdd={() => {}}
        onStep={() => {}}
        onConquer={() => {}}
      />,
    )
    expect(screen.getByTestId("catalog-item-detail-sheet")).toBeInTheDocument()
    expect(screen.getByText("Descrição completa do parque.")).toBeInTheDocument()
    await user.click(screen.getByTestId("catalog-item-detail-close"))
  expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("mostra stepper apenas com quantidade positiva", () => {
    const { rerender } = render(
      <CatalogItemDetailSheet
        item={sampleItem}
        open
        onClose={() => {}}
        quantity={0}
        addButtonLabel="+ Adicionar"
        userPoints={0}
        isVipLocked={false}
        onAdd={() => {}}
        onStep={() => {}}
        onConquer={() => {}}
      />,
    )
    expect(screen.getByTestId("detail-add-hot-park")).toBeInTheDocument()
    expect(screen.queryByTestId("detail-stepper-hot-park")).not.toBeInTheDocument()

    rerender(
      <CatalogItemDetailSheet
        item={sampleItem}
        open
        onClose={() => {}}
        quantity={2}
        addButtonLabel="+ Adicionar"
        userPoints={0}
        isVipLocked={false}
        onAdd={() => {}}
        onStep={() => {}}
        onConquer={() => {}}
      />,
    )
    expect(screen.getByTestId("detail-qty-hot-park")).toHaveTextContent("2")
  })
})