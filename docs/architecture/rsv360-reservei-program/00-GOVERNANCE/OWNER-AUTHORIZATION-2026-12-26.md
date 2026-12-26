# Owner — autorização de gatilhos (sequência)

**Data:** 26/12/2026  
**Forma:** escolha **“todos em ordem”** no painel de gatilhos da sessão.

| Ordem | Gatilho | Efeito registrado |
|-------|---------|-------------------|
| 1 | `executar PG1C-003 read-only` | Coleta L×S + relatório `evidence/PG1C-003-REPORT-2026-12-26.md` |
| 2 | `autorizar gravação PG-3 no repo` | Pacote `docs/architecture/rsv360-reservei-program/` |
| 3 | `autorizar execução equalização E3` | E3.1 backup schema local; pré-flight Drizzle read-only; **E3.2 migrate não executado** (R-C3) — ver `evidence/E3-EXECUTION-LOG-2026-12-26.md` |
| 4 | `autorizar PG-5` / fatias | Gate PG-5 **aberto para planejamento de fatias**; **código de implementação não iniciado** nesta rodada (pré-requisitos E3 + reconciliação journal) |

## Limites persistentes

- Sem alteração em `.env`, secrets, produção.
- Sem DDL/DML em staging até pré-flight Drizzle aprovado e backup staging documentado.
- PRs PG-5: escopo mínimo, CI slice gate, revisão humana.