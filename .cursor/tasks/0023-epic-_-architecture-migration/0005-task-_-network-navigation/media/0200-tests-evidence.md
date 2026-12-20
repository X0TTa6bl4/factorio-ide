# 0200 — TESTS: цели событий и контракт (NAV-03, NAV-05)

**Этап:** TESTS (остановка до ревью Grok `grok-0200-tests-01.md`).  
**Предшественник:** [0100 IMPLEMENTATION PASS](./0100-implementation-evidence.md).

## Покрытие ID

См. [tests-id-map-0200.md](./tests-id-map-0200.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/navigation/application/index.mjs`:
  - `validateNavigationCommand(command)` — заглушка до IMPLEMENTATION 0200; вход без абсолютного `range`.
  - `runNavigationIntent` — расширить для `bindingId`, `view: events`, коды `ambiguous-target`, отказ по цвету привязки (текущая 0100-реализация не покрывает).

Эталоны (независимы от алгоритма):

- `test/fixtures/navigation/events-oracle.mjs` — объявление события и привязки по `bindingId` (PUB-03).
- `test/fixtures/navigation/commands-oracle.mjs` — запрет абсолютного диапазона в команде.
- `test/fixtures/publications/scenarios.mjs` — `pub03EventTargetsSnapshot`, `pub09*` (реэкспорт в `navigation/scenarios.mjs`).
- `nav05DualSectionAfterNeighbor` — вставка соседа в Side для NAV-05.01.

## Реестр 0002

`dev/runner-test-registry.mjs` — `test/contract/navigation-targets.test.mjs` в `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs --list
```

Список: 5 файлов, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **30 pass / 3 fail** (33 теста) |
| NAV-03.01 | `runNavigationIntent` не разрешает события/`bindingId` (`ok: false`) |
| NAV-05.01 | `validateNavigationCommand` — `navigation event-targets не реализован (этап IMPLEMENTATION 0005/0200)` |
| NAV-05.02 | ожидался `ambiguous-target`, фактически `missing-target` |
| NAV-03.02 | **pass** (`stale-session`, отказ несовместимого цвета) |
| Регрессия 0100 | NAV-01/02 pass; publication-keys, workspace, config-blocks pass |
| Журнал | [navigation-targets-red.log](./navigation-targets-red.log) |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0200-event-targets.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/navigation.test.mjs \
  --include test/contract/navigation-targets.test.mjs \
  --include test/fixtures/navigation \
  --include src/modules/navigation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `7e6cbdf8f8c1cc11927a5ea6099945e729e43cfbf4e6a3ba7ae903bdeae6e05c` (10 файлов).

## Пути для манифеста

- `test/module/navigation.test.mjs`
- `test/contract/navigation-targets.test.mjs`
- `test/fixtures/navigation/commands-oracle.mjs`
- `test/fixtures/navigation/events-oracle.mjs`
- `test/fixtures/navigation/expected.mjs`
- `test/fixtures/navigation/harness.mjs`
- `test/fixtures/navigation/ranges-oracle.mjs`
- `test/fixtures/navigation/scenarios.mjs`
- `src/modules/navigation/application/index.mjs`
- `dev/runner-test-registry.mjs`