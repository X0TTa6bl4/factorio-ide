# 0400 — TESTS: итог и вклады на границе тика (PUB-01, PUB-02)

**Этап:** TESTS (остановка до ревью Grok).  
**Предшественник:** [0300 IMPLEMENTATION PASS](./grok-0300-implementation-01.md).

## Покрытие ID

См. [tests-id-map-0400.md](./tests-id-map-0400.md).

## Добавлено / изменено

| Путь | Назначение |
|---|---|
| `src/modules/publications/application/channel-values.mjs` | Заглушка IMPLEMENTATION (`publicationChannelAtBoundary`, `publicationChannelAfterPlanChange`, `publicationChannelZeroEmptyOverflow`, `publicationChannelRunHistory`) |
| `test/fixtures/publications/channel-values-oracle.mjs` | Эталон границы тика: `describeNetworkSignals` / `contributors` / подключения / `simulation.read` (без channel-values) |
| `test/fixtures/publications/scenarios.mjs` | `pub01*`, `pub02*` (+12/+3/−5, zero/empty/overflow, дерево stations для истории) |
| `test/fixtures/publications/expected.mjs` | `CHANNEL_VALUES_STUB_MARKER` |
| `test/module/publications.test.mjs` | PUB-01.01–01.02, PUB-02.01–02.02; `launchRun` без `open`-хука (сохраняет `adoptScripts` для EventCombinator) |

Продуктовые `graph-slices.mjs` / `connections.mjs` / `identity.mjs` на TESTS **не менялись**.

## Реестр 0002

Без новых путей: `publications.test.mjs`, `publication-keys.test.mjs` уже в `network-panel`.

## CLI

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs --list
```

**5 файлов, 67 тестов** (63 принятых + 4 PUB-01/02).

## RED

```sh
./dev/f-logic test:select --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs \
  --file test/unit/project/signal-contributors.test.mjs \
  --file test/unit/runtime/history.test.mjs \
  --file test/unit/runtime/tick.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **63 pass / 4 fail** |
| PUB-01.01–02, PUB-02.01–02 | `publications channel-values не реализованы (этап IMPLEMENTATION 0004/0400)` |
| PUB-03…09, publication-keys, signal-contributors, history, tick | зелёные |
| Журнал | [publication-channel-values-red.log](./publication-channel-values-red.log) |

## Манифест (preview / save)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0004-task-_-network-publications/0400-channel-values.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/channel-values.mjs \
  --include test/unit/project/signal-contributors.test.mjs \
  --include test/unit/runtime/history.test.mjs \
  --include test/unit/runtime/tick.test.mjs
```

Сохранение (только управляющий после TESTS PASS):

```sh
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 1 \
  --include test/contract/publication-keys.test.mjs \
  --include test/module/publications.test.mjs \
  --include test/fixtures/publications \
  --include src/modules/publications/application/channel-values.mjs \
  --include test/unit/project/signal-contributors.test.mjs \
  --include test/unit/runtime/history.test.mjs \
  --include test/unit/runtime/tick.test.mjs
```

| Поле | Значение |
|---|---|
| `review` | 1 |
| `sha256` | `61f23c7d7b926be631ac44d581b271eed1e7c4012af200671a2c1ae6e42b109a` |
| Файлов | 12, `status: ok` |
| Путь JSON | [0400-tests-manifest.json](./0400-tests-manifest.json) (создаётся при `save`) |

**Стоп** — `grok-0400-tests-01.md` не создаётся агентом.