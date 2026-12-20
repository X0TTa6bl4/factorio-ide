# 0400 — TESTS rev.01

**Этап:** TESTS r01 (остановка до ревью Grok `grok-0400-tests-01.md`).  
**Предшественник:** [0300](./0300-atomic-versions.md) — versions IMP r02 **GREEN** (21/21).

## Содержательные изменения

| Файл | Назначение |
|---|---|
| `test/fixtures/projection/incremental-oracle.mjs` | Эталон patch/снимка, цепочка CT-06, доставка patch vs snapshot |
| `test/fixtures/projection/incremental-scenarios.mjs` | VM-03/04/CT-06 сценарии |
| `test/fixtures/projection/incremental-expected.mjs` | Пути реестра и session id |
| `test/viewmodel/network-viewmodel.test.mjs` | VM-03.01, VM-03.02, RED incremental |
| `test/performance/projection-budget.test.mjs` | **новый** — VM-04.01, VM-04.02, реестр |
| `test/contract/projection-versions.test.mjs` | CT-06.01, CT-06.02 |
| `src/modules/network-presentation/application/incremental.mjs` | **заглушка** IMPLEMENTATION |
| `dev/runner-test-registry.mjs` | `projection-budget.test.mjs` → `network-panel` |

## Публичный контракт (до IMP)

`createNetworkPanelProjectionState` / `updateNetworkPanelProjection` / `ingestPublicationNetworkDelta` / `readNetworkPanelProjectionMetrics` / `filterPreparedSnapshotTerms` → `PROJECTION_INCREMENTAL_STUB_MARKER` или `status: 'stub'`.

## Прогон обязательной выборки

```sh
./dev/f-logic test:select --list \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/performance/projection-budget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/module/navigation.test.mjs

./dev/f-logic test:select \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/performance/projection-budget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/module/navigation.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **54 pass / 4 fail** (58 тестов) |
| RED (новые ID) | VM-03.01, VM-03.02, VM-04.01, VM-04.02 — `stub` |
| RED-контроль incremental | **2 pass** (маркер) |
| CT-06.01, CT-06.02 | **GREEN** (versions + эталон) |
| Регрессия остальной выборки | **GREEN** |
| Журнал | [projection-incremental-red-r01.log](./projection-incremental-red-r01.log) |
| Карта ID | [tests-id-map-0400.md](./tests-id-map-0400.md) |

## Манифест TESTS preview r01

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0400-incremental-projection.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/viewmodel/network-viewmodel.test.mjs \
  --include test/performance/projection-budget.test.mjs \
  --include test/contract/projection-versions.test.mjs \
  --include test/fixtures/projection/incremental-oracle.mjs \
  --include test/fixtures/projection/incremental-scenarios.mjs \
  --include test/fixtures/projection/incremental-expected.mjs \
  --include src/modules/network-presentation/application/incremental.mjs \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `f7546a0f0ab7887fe03cfc36ba3b604ac709e93b8059933fbed77e35e5bcb67f` |
| Файлов | 9 |

**save** после `grok-0400-tests-01.md` PASS — та же `--include` с `--review 1`.