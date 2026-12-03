# Fatia 4 — GlobalCart (ingressos + hotéis + combos)

> **Status:** 4.1–4.3 em `develop` da branch (GlobalCart via `IngressosCartProvider` + VIP unificado no shell) · branch `feat/ingressos-global-cart-fatia4`  
> **Depende de:** merge do [PR #641](https://github.com/reserveiviagens-tech/rsv360/pull/641) (deck 3D + VIP + drawer)  
> **Não objetivo desta fatia:** checkout multi-domínio em produção, migration backend hotéis na staging INC1.

## 1) Problema

Hoje o `/ingressos` usa:

| Peça | Escopo |
|------|--------|
| `IngressosCartProvider` | Só tickets (`IngressosTicket[]`), session `rsv-ingressos-cart-v1` |
| `useIngressosVipPoints` | Pontos/missões em `rsv360_vip_points_v1` (isolado do cart) |
| `CatalogDeck3D` | UI genérica (`CatalogItem.domain`) mas dados só vêm do adapter de ingressos |

Fatia 4 unifica **estado de compra** e **VIP** num contrato estável para reutilizar o deck em hotéis/combos sem duplicar reducer.

## 2) Interface alvo — `GlobalCartContextValue`

```typescript
// apps/site-publico/lib/cart/global-cart-types.ts (novo)

export type GlobalCartLineKind = "ingresso" | "hotel" | "combo"

export type GlobalCartLine = {
  id: string // catalog item id
  kind: GlobalCartLineKind
  qty: number
  unitPrice: number
  label: string
  /** metadados mínimos para checkout draft (sem PII) */
  meta?: {
    visitDateIso?: string | null
    skuRef?: string
  }
}

export type GlobalCartState = {
  lines: Record<string, GlobalCartLine>
  visitDateIso: string | null
  /** espelho hidratado de rsv360_vip_points_v1 */
  vip: {
    points: number
    completedMissionIds: string[]
  }
}

export type GlobalCartApi = {
  state: GlobalCartState
  summary: { totalItems: number; subtotal: number }

  getQty: (itemId: string) => number
  setQty: (item: CatalogItem, nextQty: number) => void
  clearLine: (itemId: string) => void
  clearAll: () => void
  setVisitDate: (iso: string | null) => void

  /** VIP */
  userPoints: number
  completeVipMission: (missionId: string, earnedPoints: number) => void
  canPurchaseCatalogItem: (item: CatalogItem) => boolean

  /** Combos (mantém contrato atual) */
  addComboTicketIds: (ticketIds: string[]) => void
}
```

## 3) Provider — `GlobalCartProvider`

**Arquivo:** `apps/site-publico/components/cart/GlobalCartProvider.tsx`

| Responsabilidade | Detalhe |
|------------------|---------|
| Reducer | Estender padrão de `ingressos-cart-reducer.ts` com `kind` por linha |
| Persistência cart | Reusar `INGRESSOS_CART_STORAGE_KEY` **v1** com migrador → `rsv-global-cart-v1` opcional (fase 4b) |
| Persistência VIP | `readVipPointsFromStorage` / `writeVipPointsFromStorage` **dentro** do provider (single write path) |
| Catálogo | `registerCatalog(items: CatalogItem[])` ou prop `catalogById: Record<string, CatalogLineMeta>` |

**Regra:** `setQty` valida `qty` 0–20, RBAC de VIP server-side continua no checkout — client só gate UX.

## 4) Adapters de dados

| Adapter | Arquivo | Saída |
|---------|---------|--------|
| Ingressos (existente) | `lib/ingressos/ingressos-catalog-adapter.ts` | `CatalogItem[]` `domain: "ingresso"` |
| Hotéis | `lib/hotels/hotels-catalog-adapter.ts` (novo) | mapear `hotels-data.ts` → `CatalogItem` `domain: "hotel"` |
| Combos | `lib/ingressos/combos-catalog-adapter.ts` (novo) | combos IA + pacotes parques → `domain: "combo"` |

Campos mínimos por domínio em `CatalogItem` (já existente): `id`, `title`, `price`, `image`, `tabId`, `gamification?`.

## 5) Integração UI (ordem de commits sugerida)

1. **4.1 — Tipos + `GlobalCartProvider`** com testes reducer/persist (sem trocar página)
2. **4.2 — `IngressosShellWithUrl`** troca `IngressosCartProvider` → `GlobalCartProvider` (wrapper fino ou deprecate ingressos provider)
3. **4.3 — `IngressosPageShell`** usa `useGlobalCart()`; remove `useIngressosVipPoints` duplicado
4. **4.4 — Deck multi-domínio** (opcional nesta fatia): segunda instância `CatalogDeck3D` em `/hoteis` ou aba “Combos” com `items={comboItems}`

`data-testid` existentes em ingressos **mantidos** via facade:

```typescript
export function useIngressosCart(): IngressosCartContextValue {
  return useGlobalCartIngressosFacade(useGlobalCart())
}
```

## 6) Checkout / blast radius

| Área | Ação Fatia 4 |
|------|----------------|
| `ingressos-checkout-draft` | Aceitar só `kind === "ingresso"` na v1; hotéis/combos → fila “em breve” |
| `IngressosCheckoutFlowProvider` | Sem mudança de API pública |
| Session keys | Migrador: se `rsv-ingressos-cart-v1` existe e global vazio, copiar linhas com `kind: "ingresso"` |

## 7) Testes obrigatórios

| Teste | Arquivo |
|-------|---------|
| Migração session ingressos → global | `lib/cart/__tests__/global-cart-migrate.test.ts` |
| VIP pontos único write | `lib/cart/__tests__/global-cart-vip.test.ts` |
| Facade compat ingressos | `components/ingressos/__tests__/ingressos-cart-facade.test.ts` |
| Regressão deck | reutilizar `catalog-deck-layout` + `vip-lock` |

Comandos: `npm run test` (site-publico), `frontend-typecheck` no CI.

## 8) Arquivos (checklist)

| Ação | Path |
|------|------|
| Criar | `lib/cart/global-cart-types.ts` |
| Criar | `lib/cart/global-cart-reducer.ts` |
| Criar | `lib/cart/global-cart-persistence.ts` |
| Criar | `components/cart/GlobalCartProvider.tsx` |
| Criar | `hooks/useGlobalCart.ts` |
| Criar | `lib/hotels/hotels-catalog-adapter.ts` |
| Criar | `lib/ingressos/combos-catalog-adapter.ts` |
| Alterar | `components/ingressos/IngressosShellWithUrl.tsx` |
| Alterar | `components/ingressos/IngressosPageShell.tsx` |
| Deprecar (fase 4.2+) | `IngressosCartProvider.tsx` → reexport facade |

## 9) Gate pós-#641

- [ ] `gh pr checks 641` — críticos verdes (`monorepo-build`, `frontend-typecheck`, `route-smoke`, `backend-tests` site-publico)
- [ ] Review humano + merge em `develop`
- [ ] Branch fatia 4 rebased em `develop` pós-merge

## 10) Notion

Espelhar este doc na página do projeto “RSV Ingressos — Checkout UI” (seção Fatia 4). Fonte de verdade no repo: **este arquivo**.