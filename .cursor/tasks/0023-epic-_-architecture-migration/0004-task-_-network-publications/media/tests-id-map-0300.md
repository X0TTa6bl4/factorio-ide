# 0300 — карта ID → тесты

| ID | Файл | Имя теста | Утверждение |
|---|---|---|---|
| PUB-04.01 | `test/module/publications.test.mjs` | `PUB-04.01 — пробел и подпись…` | `createEditorTopologyPlanner`: `graphKey` без heavy; индекс с подписью `pump`; `uses` среза без смены; `publicationGraphRefresh` |
| PUB-04.02 | `test/module/publications.test.mjs` | `PUB-04.02 — валидная смена порта…` | Валидный red-порт → heavy; незавершённый `green_` сохраняет `graphKey`; `publicationGraphRefresh` |
| PUB-07.01 | `test/module/publications.test.mjs` | `PUB-07.01 — обмен сетей, выход…` | На каждой ревизии срез oracle = `fullWireGraphSlices`; `publicationWireSliceMatchesFull` |
| PUB-07.02 | `test/module/publications.test.mjs` | `PUB-07.02 — владелец global и rename…` | `publicationGlobalOwnerMatchesFull` (с/без `networks`); rename `depot`→`yard`, `targetKey`; `publicationRenamePreservesGraph` |

Эталон: `test/fixtures/publications/graph-slices-oracle.mjs`. Сценарии: `pub04*` / `pub07*` в `scenarios.mjs`.

Регрессия: PUB-03.01/02, PUB-09.01/02 (module); PUB-03.03, PUB-06 (contract). Прочее по [0300-graph-slices.md](../0300-graph-slices.md#обязательные-проверки).

Связь с [pilot-test-inventory.md](../../pilot-test-inventory.md): BG-03/BG-04, перенесённые `incremental-topology.test.mjs` / `section-compile.test.mjs`.