# 0200 — TESTS: подключения и цели портов (PUB-03)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0100 implementation PASS](./grok-0100-implementation-01.md) (оркестратор).

## Покрытие ID

См. [tests-id-map-0200.md](./tests-id-map-0200.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/publications/application/connections.mjs` — заглушка до IMPLEMENTATION:
  - `buildPublicationConnections` — сети с `networkKey` / `sectionId` и сгруппированные подключения с `directions` и `portTargets`
  - `resolvePublicationPortBinding` — отказ при неверном цвете, неполном и неоднозначном адресе
  - `publicationNavigationTargets` — цели навигации для выходов событий и индекса источников (A2)

Эталон независим: `test/fixtures/publications/connections-oracle.mjs`.  
Сценарии: `test/fixtures/publications/scenarios.mjs` (`pub03*`).

## Реестр 0002

Без новых файлов — `test/contract/publication-keys.test.mjs` и `test/module/publications.test.mjs` уже в области `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs --list
```

Список: 4 файла, **48** тестов (было 45 + 3 PUB-03).

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/section-compile.test.mjs \
  --file test/unit/project/wire-scope.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **45 pass / 3 fail** (PUB-03.01–03) |
| PUB-03.01, PUB-03.02, PUB-03.03 | `publications connections не реализованы (этап IMPLEMENTATION 0004/0200)` |
| Регрессия PUB-06, PUB-09 + section-compile + wire-scope | зелёная |
| Журнал | [publication-connections-red.log](./publication-connections-red.log) |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0200-connections.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/connections.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `3ce873493ae539a16aa53ef597f614b28375c9a7bd34184fe6230da771b22262` (8 файлов). Сохранённый манифест: [0200-tests-manifest.json](./0200-tests-manifest.json).

Продуктовая реализация на IMPLEMENTATION: `connections.mjs`, связка с `outputLinks` / editor topology и индексом A2.