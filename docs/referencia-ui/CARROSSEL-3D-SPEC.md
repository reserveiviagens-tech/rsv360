# Spec — Carrossel 3D (Ingressos / `CatalogDeck3D`)

> **Fontes:** `Gemini_Collection_Image_*.webp` (layout RSV), `carrossel 3D.mp4` (motion stack/glass), implementação em `apps/site-publico/components/catalog/`.

## 1) Triagem do vídeo `carrossel 3D.mp4`

| Campo | Valor |
|--------|--------|
| Duração | ~18,8s @ 30fps |
| Resolução | 182×400 (grav. vertical / mobile) |
| Conteúdo | **Tutorial UI Airbnb** (hero stack, search sheet, stay detail) — **não** gravação da tela RSV |

**Uso recomendado do vídeo:** copiar **física de animação** (stack, mola, glass no rodapé da foto), **não** layout/copy Airbnb.

**Layout visual alvo RSV:** mockups Gemini (`docs/referencia-ui/ingressos-mockup-*.webp`).

Frames extraídos: `docs/referencia-ui/carrossel-3d-ref/frame_*.jpg`.

## 2) Dois modos (implementados)

| Modo | Viewport | Inspiração | Comportamento |
|------|-----------|------------|---------------|
| **coverflow** | ≥720px | Mock Gemini | 3 cards, `rotateY` ±11°, `translateZ`, laterais opacas ~40% |
| **stack** | <720px | Vídeo (hero stack) | Cards empilhados, `translateY` negativo, escala −9% por nível, sem `rotateY` |

## 3) Dimensões (desktop coverflow)

| Token | Regra |
|--------|--------|
| Largura do card | `min(420, max(300, ~36% × largura do palco))` — leque de 3 visíveis |
| Altura do card | 508px (large) / 476px (md) / 440px (sm-md) |
| Altura da imagem | **56%** da altura do card |
| Altura do palco | altura do card + **24px** (sem “vão” branco extra) |
| Passo lateral | ~54% do espaço livre, cap `0.9 × largura do card` |
| Perspectiva | **1600px** |
| Raio | **24px** (`rounded-[24px]`) |

## 4) Transforms (coverflow)

| dist | scale | rotateY | opacity | z |
|------|-------|---------|---------|---|
| 0 (ativo) | 1.02* / 1 | 0° | 1 | 120 |
| ±1 (lateral) | 0.88 | ∓11° | 0.68 | −70 |

\* 1.02 apenas em ≥1024px.

## 5) Transforms (stack mobile)

| dist | scale | translateY | opacity | z |
|------|-------|------------|---------|---|
| 0 | 1 | 0 | 1 | 80 |
| 1 | 0.91 | −22px | ~0.54 | −55 |
| 2 | 0.82 | −44px | ~0.36 | −110 |

## 6) Animação (Framer Motion)

| Parâmetro | Valor |
|-----------|--------|
| Spring deck | `stiffness: 340, damping: 28, mass: 0.86` (`DECK_SPRING`) |
| Spring aba | `TAB_SPRING` — pill com `layoutId` |
| Spring sheet | `SHEET_SPRING` — VIP / bottom sheet; backdrop `SHEET_BACKDROP` |
| Crossfade card | `CARD_CROSSFADE` + `blur(5–6px)` / escala 0.88–0.9 (respeita `prefers-reduced-motion`) |
| Shared hero | `DECK_ACTIVE_HERO_LAYOUT_ID` no card ativo ↔ `CatalogItemDetailSheet` (`LayoutGroup`) |
| Drawer detalhe | Toque na foto do card ativo; fechar: overlay, X ou Esc; palco com blur ao abrir |
| Drag eixo | horizontal, `dragElastic: 0.14` |
| Swipe | offset ±55px ou velocity ±300 → muda índice |
| CTA checkout | `BUTTON_TAP_SPRING` + `Loader2` quando `checkoutSubmitting` |
| Dots | `duration: 300ms`, ativo `w-7` |
| Heart tap | `HEART_SPRING` (stiffness 460) |
| Ghost badge | só card **ativo**, timing em `GHOST_BADGE_TIMING` |

## 7) Efeitos visuais

- **Sombra ativo:** `shadow-2xl shadow-blue-900/15`, borda `border-blue-300`
- **Rodapé glass na foto:** gradiente `from-black/50 to-transparent` (não cobre título do card)
- **Ghost offer:** pill âmbar, **sem** `backdrop-blur` no badge (evita faixa fosca)
- **Laterais coverflow:** `backface-visibility: hidden` + `z` para não sobrepor face branca

## 8) Navegação

- Setas circulares 36px, flanqueando dots (mock Gemini)
- Tabs opcionais (meia-entrada) com `layoutId` pill

## 9) Arquivos

| Arquivo | Papel |
|---------|--------|
| `CatalogDeck3D.tsx` | UI + gestures |
| `catalog-deck-layout.ts` | Métricas e transforms |
| `catalog-motion.ts` | Springs / ghost timing |
| `GhostOfferBadge.tsx` | Micro-interação oferta |

## 10) Validação

```powershell
npm run test --workspace=apps/site-publico -- --testPathPattern="catalog|vip-lock"
```

Smoke visual: `http://localhost:3010/ingressos` — redimensionar <720px (stack) e ≥1024px (coverflow).