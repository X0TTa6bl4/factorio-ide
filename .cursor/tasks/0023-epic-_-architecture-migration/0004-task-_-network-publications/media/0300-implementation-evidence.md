# 0300 — IMPLEMENTATION: подтверждённые срезы графа (PUB-04, PUB-07)

**Этап:** IMPLEMENTATION (остановка до `grok-0300-implementation-01.md`).  
**TESTS PASS:** [grok-0300-tests-01.md](./grok-0300-tests-01.md), manifest sha `65d89336e14fb84b5b48df567df2fe46ff108c1b48e741ec8c2eca557ac249c1` (`review: 1`).

Утверждённые тесты, фикстуры манифеста и `graph-slices-oracle.mjs` **не менялись**.

## Продукт

Единственный изменённый продуктовый файл:

- `src/modules/publications/application/graph-slices.mjs` — `publicationGraphRefresh`, `publicationWireSliceMatchesFull`, `publicationGlobalOwnerMatchesFull`, `publicationRenamePreservesGraph` (сверка с `probeSectionBundles` / `previewSectionWires`, планировщик, индекс `buildSourceTargetIndex`; при rename — `applyTargetCorrespondence` для сохранения `targetKey` в сессии).

## Manifest check

```sh
python3 -B .cursor/scripts/test_manifest.py check \
  --task .cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0300-graph-slices.md
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` | `65d89336e14fb84b5b48df567df2fe46ff108c1b48e741ec8c2eca557ac249c1` |
| `changed` | только `src/modules/publications/application/graph-slices.mjs` |
| `added` / `removed` | пусто (фикстуры и тесты манифеста без расхождений) |
| `status` | `mismatch` — ожидаемо: реализация заменила зафиксированную на TESTS заглушку в единственном продуктовом файле из состава манифеста |

## Обязательная выборка (GREEN)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/incremental-topology.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **63 pass / 0 fail** |
| PUB-04.01–04.02, PUB-07.01–07.02 + PUB-03/06/09 + incremental + compile + wire-scope | зелёные |
| Журнал | [publication-graph-slices-green.log](./publication-graph-slices-green.log) |

**Стоп** — `grok-0300-implementation-01.md` не создаётся агентом.