# 0400 — IMPLEMENTATION rev.01

**Этап:** IMPLEMENTATION verify r01 (остановка до `grok-0400-implementation-01.md`).  
**TESTS PASS:** sha `f7546a0f0ab7887fe03cfc36ba3b604ac709e93b8059933fbed77e35e5bcb67f` — [grok-0400-tests-01.md](./grok-0400-tests-01.md), review 1.

## Реализация

| Файл | Изменение |
|---|---|
| `src/modules/network-presentation/application/incremental.mjs` | Пять экспортов: состояние проекции, `updateNetworkPanelProjection`, `ingestPublicationNetworkDelta`, метрики, `filterPreparedSnapshotTerms` (кеш WeakMap) |
| `src/modules/network-presentation/application/snapshot.mjs` | `projectNetworkRowFromInput` + `buildNetworkRow` — локальная строка сети для дельты без полного обхода |

Frozen из манифеста TESTS r01 **не менялись**: тесты, oracle, scenarios, registry, `index.mjs`.

## Manifest check

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0400-incremental-projection.md"
```

| Поле | Значение |
|---|---|
| `status` | `mismatch` (ожидаемо после IMP) |
| `changed` | **только** `src/modules/network-presentation/application/incremental.mjs` |
| `added` / `removed` | пусто |
| Вне манифеста | `snapshot.mjs` (хелпер одной сети) |

## GREEN (обязательный перечень шага)

```sh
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
| Исход | **58 pass / 0 fail** |
| VM-03.01, VM-03.02, VM-04.01, VM-04.02 | зелёные |
| CT-06.01, CT-06.02 + регрессия | зелёные |
| RED-контроль incremental (null → маркер) | **2 pass** |
| Журнал | [projection-incremental-green-r01.log](./projection-incremental-green-r01.log) |