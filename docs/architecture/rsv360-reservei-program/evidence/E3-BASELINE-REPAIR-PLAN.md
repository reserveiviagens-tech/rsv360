# E3 — Plano de baseline repair (Drizzle)

**Data:** 26/12/2026  
**Contexto:** Owner autorizou concluir E3 (backup S + migrate S) na sequência de gatilhos.

## Estados (evidência)

| Ambiente | `__drizzle_migrations` | Journal repo HEAD |
|----------|------------------------|-------------------|
| Local docker | 67 | 69 tags (idx 0–68) |
| Staging | 62 (pré-migrate rodada) | Deploy path historicamente 59 tags; sincronizar antes de migrate |

**Divergência conhecida (D1 #9c):** hashes no DB reflect **blobs históricos** aplicados; HEAD atual de `0059–0061` difere — migrator usa **hash do arquivo em disco**; migrations já aplicadas com hash antigo **não** reexecutam.

## Estratégia adotada nesta rodada (staging) — **executada**

1. **Backup** — `staging-schema-only-2026-12-26.sql`.
2. **Sync journal** — `scp` + `docker cp` para `/workspace/backend/drizzle/` (imagem não monta host path).
3. **Preflight** — `node scripts/drizzle-migrate-preflight.mjs` (regra `when` > último `created_at`).
4. **Apply** — `npm run migrate` → **7** entradas (0062–0069); total DB **69** = journal HEAD.
5. **Nota:** comparar só SHA-256 HEAD vs DB **superestima** pending (D1 #9c); runtime Drizzle usa **`created_at` / `when`**.

## Baseline repair (se migrate falhar ou DB órfão)

| Cenário | Ação documentada (não automática) |
|---------|-------------------------------------|
| DB sem `drizzle` schema | Rodar primeira migration em DB vazio **ou** restore |
| Journal adiantado vs deploy | Alt-A: alinhar deploy path ao HEAD antes de migrate |
| 3 hashes órfãos (ids 98–100) | Já identificados como 0059–0061 históricos (D1 §4) — **não** apagar |
| Local 67 vs journal 69 | Aplicar pendentes locais após staging validado |

## Proibições

- `DELETE FROM drizzle.__drizzle_migrations` sem gate.
- Migrate em produção.
- Stamp manual de hash sem prova do SQL aplicado.