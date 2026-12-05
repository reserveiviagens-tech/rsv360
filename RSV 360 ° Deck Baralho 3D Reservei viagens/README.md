# Baralho Deck Livro 3D RSV 360°

Projeto independente com somente o carrossel 3D de ingressos e uma demonstração local. Não depende do marketplace, do app de hospedagens nem de bibliotecas internas do workspace original.

## Efeitos e controles

- Card central em primeiro plano, com laterais inclinadas, recuadas e levemente esmaecidas.
- Transições de entrada e saída em perspectiva, com profundidade e rotação como páginas de um livro.
- Navegação por setas, pontos, teclado e gesto de deslizar.
- Ajustes para desktop, tablet, celular e telas baixas em modo paisagem.
- Suporte a `prefers-reduced-motion`, mantendo um giro 3D mais curto e suave.
- Cards demonstrativos e imagens locais incluídos.

## Executar

Requisitos: Node.js 20.19+ e pnpm 9+.

```bash
pnpm install
pnpm dev
```

Abra `http://localhost:5173`.

Para verificar:

```bash
pnpm typecheck
pnpm build
pnpm preview
```

## Reutilizar o componente

Copie `src/BookDeck3D.tsx` e `src/BookDeck3D.css` para um projeto React. Instale `framer-motion` e `lucide-react` e passe uma lista de ingressos pela propriedade `items`. O formato está exportado como `BookDeckTicket`.

```tsx
<BookDeck3D items={ingressos} initialIndex={0} />
```

As imagens de exemplo estão em `src/assets/` e os dados em `src/data/tickets.ts`. Substitua os dados e imagens mantendo as propriedades de `BookDeckTicket`.
