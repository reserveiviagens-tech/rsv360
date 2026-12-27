# PG5 Gate 4 — Revisão independente v4 (drill restore + migrate)

**Data:** 2026-12-27  
**v1–v3:** inalterados.

## Conclusão drill

| Critério | L | S |
|----------|---|---|
| Restore Fase 0 efêmero | OK (#679 + repetido) | OK |
| Migrate 0069–72 ou 0070–72 no efêmero | OK (4 pending L) | OK (3 pending S) |
| Hash SQL 0070–72 vs `main` | MATCH | MATCH |
| Estruturas PG-5 pós-drill | PRESENT | PRESENT |
| RLS 2a qual/with_check true | MATCH | MATCH (SELECT pós-migrate; `pg5-validation-drill-postcheck-S.tsv`) |
| Match estrutural TSV #678 | MATCH_DRILL | MATCH_DRILL |
| Operacional tocado | FALSE | FALSE |

**Distinção:** drill prova **recuperação reproduzível** backup Fase 0 + migrations versionadas → estado pós-ops **estrutural** alinhado a #678. Não revalida o banco operacional ao vivo.

## Nota S (suplemento 2026-12-27)

A execução inicial do drill destruiu o container S antes dos SELECTs estruturais. **Suplemento** `pg5-drill-s-postcheck` repetiu restore+migrate em efêmero e registrou SELECTs em `pg5-validation-drill-postcheck-S.tsv` (PG-5, FK 0070, RLS 2a).

## Gate 4

**Proposta FECHADO (documental / recuperação)** — decisão formal do Owner após leitura desta v4 + TSVs:
- list + restore efêmero;
- restore + migrate até 0072 em efêmero;
- equivalência estrutural com evidência pós-ops #678.

**Permanece PARCIAL / pendência operacional separada:**
- reconciliação checkout VPS (`PG5-VPS-CHECKOUT-RECONCILIATION-PLAN.md`).

## Fase 5

**BLOQUEADA** — sem autorização Owner por ambiente.