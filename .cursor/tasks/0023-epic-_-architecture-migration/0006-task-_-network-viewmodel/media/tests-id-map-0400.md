# 0400 — карта ID тестов (incremental projection)

**Этап:** TESTS r01 (остановка до ревью Grok `grok-0400-tests-01.md`).

| ID | Файл | Имя теста |
|---|---|---|
| реестр | `test/performance/projection-budget.test.mjs` | `реестр 0002 — projection-budget.test.mjs зарегистрирован в области network-panel` |
| VM-03.01 | `test/viewmodel/network-viewmodel.test.mjs` | `VM-03.01 — v1→v2: дельта только затронутый ключ и повтор без версии` |
| VM-03.02 | `test/viewmodel/network-viewmodel.test.mjs` | `VM-03.02 — добавить и удалить строку: сосед без изменений` |
| VM-04.01 | `test/performance/projection-budget.test.mjs` | `VM-04.01 — 1000 сетей: одна дельта, метрики и локальный фильтр` |
| VM-04.02 | `test/performance/projection-budget.test.mjs` | `VM-04.02 — сосед и смена владельца global: ключи и локальный порядок` |
| CT-06.01 | `test/contract/projection-versions.test.mjs` | `CT-06.01 — A/v10: цепочка add/remove/fix/reorder/stale/back и полный снимок` |
| CT-06.02 | `test/contract/projection-versions.test.mjs` | `CT-06.02 — восстановление, сессия B и контроль искажённого значения` |
| RED incremental (viewmodel) | `test/viewmodel/network-viewmodel.test.mjs` | `контроль TESTS — заглушка incremental предъявляет маркер RED` → `PROJECTION_INCREMENTAL_STUB_MARKER` |
| RED incremental (budget) | `test/performance/projection-budget.test.mjs` | `контроль TESTS — заглушка incremental budget предъявляет маркер RED` → `PROJECTION_INCREMENTAL_STUB_MARKER` |

## Регрессия (обязательный перечень 8 файлов)

52 ранее принятых теста в выборке + 2 RED-контроля incremental — **GREEN**. Новые VM-03/VM-04 — **RED** (`status: 'stub'`). Журнал: [projection-incremental-red-r01.log](./projection-incremental-red-r01.log).