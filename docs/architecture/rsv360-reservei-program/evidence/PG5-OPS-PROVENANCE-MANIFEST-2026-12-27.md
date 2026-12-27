# PG5-OPS — Manifesto de proveniência (pós-ops)

**Auditoria:** independente, read-only. **Não** atesta checkout VPS nem restore de backups.

## Commits de referência

| Papel | SHA | Notas |
|-------|-----|--------|
| `main` local pós-ops (workstation) | `b0f2b1f4f2eb8be853877a0f42d4d9bf659a4942` | Merge PR **#677** (evidência pré-ops + coletores) |
| Coleta `ref_commit` nos TSV | `1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745` | Tag de código nos scripts de coleta |
| Checkout VPS (relato log) | `94c2ba7cc83e93f8e6d845e68ac5ad92f2f5e791` | **Não revalidado** nesta auditoria via SSH |

## SHA-256 — migrations versionadas (`main` @ `b0f2b1f4`)

Validado localmente (SHA-256 do arquivo em disco):

| Arquivo | SHA-256 |
|---------|---------|
| `backend/drizzle/0070_tenancy_membership.sql` | `282740ab7289efdd7086961e9195d36ccd9ac2accbfb4899c8fd9bbe30da6f54` |
| `backend/drizzle/0071_customer_tenant_relationships.sql` | `cfcd9bdb8eeafd718c1edd2611a5ce1fba77304064bdab206f7ff22b04ef50eb` |
| `backend/drizzle/0072_rls_phase2_prep.sql` | `69cb42c86d3ddaaf42b81a7d8448b9e574fe52d80696aa2f555a8c4d7458435a` |
| `backend/drizzle/meta/_journal.json` | `78b741517bcb500e064f2405612e1d7da06853d67bbde9aea0fb3fd1d745a8be` |

## Tracking Drizzle nos bancos (TSV pós-ops)

Hashes gravados em `drizzle.__drizzle_migrations` para tags PG-5:

| Tag | `created_at` | Hash L (id) | Hash S (id) | `hash_match` (diff) |
|-----|--------------|-------------|-------------|---------------------|
| 0070 | 1788578000000 | `282740ab…` (71) | `282740ab…` (108) | true |
| 0071 | 1788579000000 | `cfcd9bdb…` (72) | `cfcd9bdb…` (109) | true |
| 0072 | 1788580000000 | `69cb42c8…` (73) | `69cb42c8…` (110) | true |

## Dimensões de proveniência (separadas)

1. **Integridade do arquivo de origem** — `CONFIRMADO` para bytes acima em `b0f2b1f4`.
2. **Integridade da cópia VPS** — `PARCIAL`: relato + hash host VPS no log; **sem** cópia local dos bytes do container para re-hash nesta auditoria.
3. **Checkout operacional VPS** — `DIVERGENTE` do `origin/main` (drift relatado); pendência operacional.

## Relação PR #677

PR **#677** (merged) contém TSVs **pré-ops** (tags NOT_RECORDED). Este pacote **pós-ops** substitui apenas os artefatos de evidência no working tree; não altera #677 no histórico Git até novo PR.