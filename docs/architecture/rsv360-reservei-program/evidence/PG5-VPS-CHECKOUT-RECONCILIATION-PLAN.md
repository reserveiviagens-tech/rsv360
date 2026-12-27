# PG5 — Plano de reconciliação checkout VPS (proposta, não executado)

**Status:** PROPOSTA · **sem deploy** nesta trilha.

## Situação documentada

- Checkout operacional S: `94c2ba7` (~291 commits atrás de `origin/main` no relato PG5-OPS).
- Migrations 0070–72 aplicadas via `docker cp` + `migrate.mjs` no container backend.
- Hashes SQL em `__drizzle_migrations` coincidem com `main` @ `b0f2b1f4` / `33f1a744`.

## Objetivo

Alinhar árvore de trabalho do host `/opt/rsv360-staging` com `main` **sem** perder rastreabilidade nem aplicar deploy automático.

## Passos sugeridos (manual, janela de manutenção)

1. Backup full + schema (já existem em `pg5-ops/`).
2. `git fetch origin` no host; registrar `HEAD` antes/depois.
3. Tag anotada no checkout atual (`ops-pre-reconcile-94c2ba7`).
4. Revisar diff `94c2ba7..origin/main` — migrations já aplicadas no DB não devem ser reaplicadas cegamente.
5. Checkout ou reset **somente** após plano de migrate pendente vazio e revisão humana.
6. Rebuild/restart containers — **fora** do escopo Gate 4 restore; exige autorização operacional separada.

## Risco

Drift entre bytes no disco do VPS e histórico Git; mitigação: manifest de proveniência + hashes Drizzle já em evidência #678.