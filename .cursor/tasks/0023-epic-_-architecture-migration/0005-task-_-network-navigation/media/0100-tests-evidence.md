# 0100 — TESTS: адрес блока и выхода (NAV-01, NAV-02)

**Этап:** TESTS (остановка до ревью Grok `grok-0100-tests-01.md`).  
**Предшественник:** [0004 closure](../../0004-task-_-network-publications/media/0004-task-closure-summary.md).

## Покрытие ID

См. [tests-id-map-0100.md](./tests-id-map-0100.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/navigation/application/index.mjs` — заглушка до IMPLEMENTATION:
  - `runNavigationIntent(context, intent, ports)` — сессия, `targetKey`, `sectionId`, `view`, `port`, согласование `acceptedIndexRevision` / `documentRevision`; один вызов `openPort(plan)` при успехе; коды `pending-index`, `missing-target`.

Эталон диапазонов независим: `test/fixtures/navigation/ranges-oracle.mjs` (комбинаторный индекс + `editorTopology.ports`).  
Фикстуры: `test/fixtures/navigation/scenarios.mjs` (два раздела с `A1`, arithmetic с `red_output`/`green_output` в Side `s2`; сдвиг и удаление A1).  
Ключи сессии: `buildSourceTargetIndex` из [identity.mjs](../../../../../src/modules/publications/application/identity.mjs) (0004).

## Реестр 0002

`dev/runner-test-registry.mjs` — область `network-panel` для `test/module/navigation.test.mjs`.

## CLI

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs --list
```

Список: 4 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/module/navigation.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/editor/config-blocks.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **24 pass / 4 fail** (реестр navigation зелёный) |
| NAV-01.01 … NAV-02.02 | `navigation resolve-target не реализован (этап IMPLEMENTATION 0005/0100)` |
| Журнал | [navigation-red.log](./navigation-red.log) |
| Регрессия 0004 | `publication-keys` 4/4 pass |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0005-task-_-network-navigation/0100-resolve-target.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/navigation.test.mjs \
  --include test/fixtures/navigation \
  --include src/modules/navigation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `2c2b619be778685d953a24db05e18b2b83b07739eb745302cc7ac1d53c52204a` (7 файлов). Сохранение манифеста — после `grok-0100-tests-01.md` PASS.

## Пути для манифеста управляющего

- `test/module/navigation.test.mjs`
- `test/fixtures/navigation/expected.mjs`
- `test/fixtures/navigation/harness.mjs`
- `test/fixtures/navigation/ranges-oracle.mjs`
- `test/fixtures/navigation/scenarios.mjs`
- `src/modules/navigation/application/index.mjs`
- `dev/runner-test-registry.mjs`

Продуктовая реализация на IMPLEMENTATION: `runNavigationIntent`, согласование с Language/индексом и портом Workspace; DOM и браузерный эффект — шаги 0200/0300.