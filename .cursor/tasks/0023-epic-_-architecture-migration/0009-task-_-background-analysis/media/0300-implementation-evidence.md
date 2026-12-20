# 0300 — IMPLEMENTATION rev.01

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0300-implementation-01.md`).  
**TESTS (frozen):** [grok-0300-tests-01.md](./grok-0300-tests-01.md), sha `9b429050be82edbabc72b3b2aa3ec3edb873c6eae5194c15b3a5c7bfcfa91edb`, review 1, 8 файлов.

## Изменения продукта

| Файл | Изменение |
|---|---|
| `src/modules/analysis-graph/application/index.mjs` | `createAnalysisGraphPort`: `acceptWorkerPublication`, `readPublication`, `confirmBlockRename`, `readTelemetry`; применение ответа Worker без полного расчёта |
| `src/section-compile.js` | `previewSectionWires` через `inspectedForEditorTopology` (без `inspectSectionsWork`); `primeInspectSectionsMemo` для кэша лёгкой топологии при apply графа |

`test/**` и фикстуры **не менялись** (frozen TESTS).

## Поведение BG-GRAPH

- **Применение Worker** — публикация (срезы, порты, привязки, владелец) копируется из ответа; `requestId` фиксируется в `metrics.acceptedRequestIds`.
- **Rename блока** — `graphKey` прежний, подпись `yard` в connections, `labelRange`/`labelRangeBefore` по схеме раздела.
- **Main** — `metrics.fullGraphKeys`, `probeSectionBundles`, `inspectSectionsOnMain` остаются 0; `inspectSectionsWorkCount` на пути apply/rename не растёт (лёгкий preview + prime memo).

## Сверка frozen манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0300-analysis-graph.md
```

| Поле | Значение |
|---|---|
| `status` | `mismatch` (ожидаемо: реализация заменила stub в единственном prod-файле манифеста) |
| `changed` | **только** `src/modules/analysis-graph/application/index.mjs` |
| `test/**`, фикстуры, реестр | без drift |

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/contract/analysis-graph.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/unit/editor/analysis-reuse.test.mjs \
  --file test/unit/editor/config-incremental.test.mjs
```

| Поле | Значение |
|---|---|
| Итог | **45/45 GREEN** |
| BG-GRAPH.01, BG-GRAPH.02 | pass |
| Журнал | [analysis-graph-green-0300-implementation-r01.log](./analysis-graph-green-0300-implementation-r01.log) |

## ID → результат

| ID | Статус |
|---|---|
| BG-GRAPH.01 | pass |
| BG-GRAPH.02 | pass |
| реестр, контроль заглушки | pass |
| регрессия обязательного select | pass |

Коммит не выполнялся.