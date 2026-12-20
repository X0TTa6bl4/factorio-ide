# 0300 — TESTS: подтверждённые срезы графа (PUB-04, PUB-07)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0200 IMPLEMENTATION PASS](./grok-0200-implementation-03.md) (manifest review 2).

## Покрытие ID

См. [tests-id-map-0300.md](./tests-id-map-0300.md).

## Добавлено

| Путь | Назначение |
|---|---|
| `src/modules/publications/application/graph-slices.mjs` | Заглушка IMPLEMENTATION |
| `test/fixtures/publications/graph-slices-oracle.mjs` | Независимый эталон `previewSectionWires` / `inspectSections` / `wireGraphKey` |
| `test/fixtures/publications/scenarios.mjs` | `pub04*`, `pub07*` |
| `test/fixtures/publications/expected.mjs` | `GRAPH_SLICES_STUB_MARKER` |
| `test/module/publications.test.mjs` | PUB-04.01/02, PUB-07.01/02 |
| `dev/runner-test-registry.mjs` | `incremental-topology.test.mjs` → область `network-panel` |

Продуктовые `connections.mjs` / `section-compile` (0200) **не менялись** на TESTS.

## Реестр 0002

`publications.test.mjs`, `publication-keys.test.mjs`, `incremental-topology.test.mjs` в `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs --list
```

**5 файлов, 63 теста** (было 59 + 4 PUB-04/07).

## RED

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **59 pass / 4 fail** |
| PUB-04.01–07.02 | `publications graph-slices не реализованы (этап IMPLEMENTATION 0004/0300)` |
| PUB-03, PUB-06, PUB-09 + incremental + compile + wire-scope | зелёные |
| Журнал | [publication-graph-slices-red.log](./publication-graph-slices-red.log) |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0300-graph-slices.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/graph-slices.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` | `65d89336e14fb84b5b48df567df2fe46ff108c1b48e741ec8c2eca557ac249c1` |
| Файлов | 9, `status: ok` |
| Сохранённый | [0300-tests-manifest.json](./0300-tests-manifest.json) |

**Стоп** — `grok-0300-tests-01.md` не создаётся агентом.