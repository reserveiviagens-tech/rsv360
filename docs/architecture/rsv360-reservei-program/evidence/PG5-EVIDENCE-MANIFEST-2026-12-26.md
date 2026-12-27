# PG-5 — Manifesto de evidência read-only (L/S)

**Tipo:** somente evidência operacional (TSV + manifesto). **Não** substitui o PR de documentação [#676](https://github.com/reserveiviagens-tech/rsv360/pull/676).

| Campo | Valor |
|--------|--------|
| `ref_commit` (código referenciado) | `1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745` |
| Coleta primária | `2026-12-26T22:07:37Z` (L), `2026-12-26T22:07:58Z` (S) UTC |
| Coleta complementar | `2026-12-26T22:23:01Z` (L), `2026-12-26T22:23:11Z` (S) UTC |
| Ambientes | **L** — Docker `rsv360-postgres` / `rsv_360_ecosystem`; **S** — SSH `rsv360-staging` |
| Modo | `BEGIN TRANSACTION READ ONLY` + `SELECT` apenas |
| **Não executado** | migrate, preflight operacional, flags, DDL/DML, smoke de escrita, RLS 2b, produção |

## Integridade (SHA-256 do corpo atestado)

O digest em cada TSV (`RUN` / `tsv_sha256`) cobre **cabeçalho + linhas de dados + newline final**, **excluindo** a linha `tsv_sha256`.

| Artefato | SHA-256 atestado |
|----------|------------------|
| `pg5-validation-L.tsv` | `25358cdf08ebcf9f682f5e9f3795e3820547198ab7c5e24b845bd97509293ada` |
| `pg5-validation-S.tsv` | `77079d0222b663ca226bca07ce2b9c9a95653d74e185139baf611c352f33193f` |
| `pg5-validation-migrations-L.tsv` | `2e1464069a215cf06b1077eef54c6aa6023b941bd886b5134e59708d05d6e01e` |
| `pg5-validation-migrations-S.tsv` | `d80532945255316fe4fb31a5dbde91855250c5aa965a1de2d6496e4e20df76fa` |
| `pg5-validation-migrations-diff.tsv` | `bd1e2ad5a41bb7ac1dbcc777fcbd66c995a1cc6776eca9d8faafe3b1dc9b521e` |
| `pg5-validation-properties-constraints-L.tsv` | `fb1521e5d8be6a49c9378d88efa623347cabd859cd939875952c94fb8f20e27d` |
| `pg5-validation-properties-constraints-S.tsv` | `3c993905253010f03ee0744a91b5ab4d3141f8db8d33e617a2ed4fd3b1cf4413` |
| `pg5-validation-rls-policies-L.tsv` | `a119b9e4d5e8762666b9e2283874b472e4774331f75a978a407b7ae07f6a8ff5` |
| `pg5-validation-rls-policies-S.tsv` | `e830cbaa017454abc7758a439055e742d17a108e20e98d110babe8d648f0a0cf` |

## Classificação consolidada (owner — coleta PG-5)

| Bloco | L | S |
|-------|---|---|
| Tags 0070–0072 | Não registradas | Não registradas |
| `enterprise_users` | Parcial / legado (vazia) | Ausente |
| `property_users` / `customer_tenant_relationships` | Ausentes | Ausentes |
| Último `created_at` Drizzle (journal) | `0068_crm_rental_sign_ext` | `0069_crm_rental_sign_cpf_masked` |
| `properties_enterprise_id_fkey` (0070) | Ausente (coluna `enterprise_id` NOT NULL) | Idem |
| RLS / policies (tabelas existentes) | RLS off; 0 policies | RLS off; 0 policies |

**Conclusão operacional:** PG-5 **versionado** em `main`; **não aplicado** nos bancos L/S conforme estruturas e tags verificadas.

## Reprodução (operador)

```bash
node backend/scripts/pg5-readonly-validation-collect.mjs
node backend/scripts/pg5-readonly-validation-supplement.mjs
```

Requer acesso L (Docker) e S (SSH) configurados como na coleta original.

## Notas de leitura

- Diff de migrations: comparar por **`created_at`**, não por `id` (serial por ambiente). Ver bloco `CREATED_AT` / `SUMMARY` em `pg5-validation-migrations-diff.tsv`.
- PG3-P04 no coletor primário: chave `orphan_decided_by` = presença da **coluna** `decided_by`, não contagem de órfãos.