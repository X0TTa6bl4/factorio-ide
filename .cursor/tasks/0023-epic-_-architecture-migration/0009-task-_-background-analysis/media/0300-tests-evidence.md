# 0300 — TESTS rev.01

**Этап:** TESTS (остановка до ревью Grok `grok-0300-tests-01.md`).  
**Предшественник:** [0200 closure](./grok-0200-implementation-02.md), manifest review 2 sha `738251f89ab48f068719502e5f8ca6096b7ee2610315b004ac388d70de5d2d17`.

## Содержательные изменения

| Файл | Изменение |
|---|---|
| `test/contract/analysis-graph.test.mjs` | **BG-GRAPH.01**, **BG-GRAPH.02**, реестр, контроль заглушки |
| `test/fixtures/analysis-graph/*` | `expected`, `metrics`, `worker-oracle`, `harness` (порт + controller) |
| `test/fixtures/publications/graph-slices-oracle.mjs` | `eventBindingSignature` для сравнения привязок событий |
| `src/modules/analysis-graph/application/index.mjs` | Заглушка `ANALYSIS_GRAPH_STUB_MARKER` |
| `dev/runner-test-registry.mjs` | `test/contract/analysis-graph.test.mjs` в `network-panel` |

## Контракт probe (ожидается на IMPLEMENTATION)

`createAnalysisGraphPort({ controller, metrics })` — методы:

| Метод | Назначение |
|---|---|
| `acceptWorkerPublication({ snapshot, outcome, envelope })` | Применить ответ Worker; публикация = эталон ревизии; `requestId` совпадает |
| `readPublication()` | Текущий граф: `graphKey`, `slices`, `portAttachments`, `eventBindings`, `globalOwnerSectionId` |
| `confirmBlockRename({ snapshot, sessionId, rename, index })` | Подтверждённый rename: прежний `graphKey`, обновлённые подпись/диапазон, сохранённый `targetKey` |
| `readTelemetry()` | Счётчики main: `fullGraphKeys`, `probeSectionBundles`, `inspectSectionsOnMain` = 0 на пути apply |

Эталон Worker в TESTS строится только в `worker-oracle.mjs` (имитация транспорта); порт **не** должен вызывать полный `inspectSections` / `probeSectionBundles` на main при применении.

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

| Срез | Результат |
|---|---|
| Всего | **43/45** (2 FAIL — ожидаемый RED) |
| RED | **BG-GRAPH.01**, **BG-GRAPH.02** — заглушка `createAnalysisGraphPort` |
| GREEN | реестр, контроль заглушки, регрессия controller/recovery/keys/publications/reuse/incremental |
| Журнал | [analysis-graph-red-0300-tests.log](./analysis-graph-red-0300-tests.log) |

### Причины RED (кратко)

1. **Заглушка** `createAnalysisGraphPort` — harness не может применить публикацию Worker на main без повторного полного расчёта.
2. Сценарии **PUB-07** (перестановки портов/выхода/привязок, владелец global, rename) уже зафиксированы в тестах; реализация — этап IMPLEMENTATION.

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0300-analysis-graph.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/analysis-graph.test.mjs \
  --include test/fixtures/analysis-graph \
  --include test/fixtures/publications/graph-slices-oracle.mjs \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-graph/application/index.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `9b429050be82edbabc72b3b2aa3ec3edb873c6eae5194c15b3a5c7bfcfa91edb` |
| Файлов | 8 |
| `save` | После `grok-0300-tests-01.md` PASS |

Карта ID: [tests-id-map-0300.md](./tests-id-map-0300.md).

Коммит не выполнялся.

**Продолжение:** [0300-implementation-evidence.md](./0300-implementation-evidence.md) (IMP r01, **45/45 GREEN**).