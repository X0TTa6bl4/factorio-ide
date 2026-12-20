# 0500 — TESTS: дельта тика и стоимость чтения (PUB-05, PUB-08)

**Этап:** TESTS (остановка до ревью Grok).  
**Предшественник:** [0400 IMPLEMENTATION PASS](./grok-0400-implementation-01.md).

## Покрытие ID

См. [tests-id-map-0500.md](./tests-id-map-0500.md).

## Добавлено / изменено

| Путь | Назначение |
|---|---|
| `src/modules/publications/application/publication-delta.mjs` | Заглушка IMPLEMENTATION (`publicationRepeatReadsBudget`, `publicationTransitionOrder`, `publicationThousandNetworkDelta`, `publicationHistoryCaptureBudget`, `publicationPulseContributionDelta`) |
| `src/modules/publications/application/publication-metrics.mjs` | Скелет счётчиков на `Simulation` (`readPublicationMetrics`, `resetPublicationMetrics`) |
| `src/section-compile.js` | Геттер `run.simulation` для метрик и бюджета |
| `test/fixtures/publications/delta-oracle.mjs` | Эталон повторных чтений, order, бюджета, config-editor smoke |
| `test/fixtures/publications/scenarios.mjs` | `pub08Thousand*`, `pub08EqualSum*`, `pub08PulseSnapshot` |
| `test/fixtures/publications/expected.mjs` | `DELTA_STUB_MARKER` |
| `test/module/publications.test.mjs` | PUB-05.01, PUB-05.02 |
| `test/performance/publication-budget.test.mjs` | PUB-08.01–08.03 |
| `dev/runner-test-registry.mjs` | `publication-budget.test.mjs` → `network-panel` |

Продуктовые `channel-values.mjs` / `graph-slices.mjs` на TESTS **не менялись**.

## Реестр 0002

Добавлен путь: `test/performance/publication-budget.test.mjs` в `NETWORK_PANEL_TESTS`.

## CLI

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/performance/publication-budget.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/project/wire-scope.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs --list
```

**10 файлов, 133 теста** (128 принятых + 5 новых PUB-05/08).

## RED

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/performance/publication-budget.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/project/wire-scope.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **128 pass / 5 fail** |
| PUB-05.01–05.02, PUB-08.01–08.03 | `publications publication-delta не реализованы (этап IMPLEMENTATION 0004/0500)` |
| PUB-01…04, 07, 09, workspace, keys, регрессия unit | зелёные |
| Журнал | [publication-delta-red.log](./publication-delta-red.log) |

Контроль PUB-08.02: `controlDoubleReadBudget` даёт `publicationReads=2` при штатном бюджете `≤1`.

## Манифест (preview / save)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0500-publication-delta.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/publications.test.mjs \
  --include test/performance/publication-budget.test.mjs \
  --include test/module/workspace.test.mjs \
  --include test/contract/publication-keys.test.mjs \
  --include test/unit/project/incremental-topology.test.mjs \
  --include test/unit/project/section-compile.test.mjs \
  --include test/unit/project/signal-contributors.test.mjs \
  --include test/unit/project/wire-scope.test.mjs \
  --include test/unit/runtime/history.test.mjs \
  --include test/unit/runtime/tick.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/publication-delta.mjs \
  --include src/modules/publications/application/publication-metrics.mjs \
  --include src/section-compile.js
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` | `5f021478150e9d957b529538d80e2a50486dccba8ccfb61bff580d7c02ecdc76` |
| Файлов | 20, `status: ok` |
| Путь JSON | [0500-tests-manifest.json](./0500-tests-manifest.json) (создаётся при `save`) |

**Стоп** — `grok-0500-tests-01.md` не создаётся агентом.