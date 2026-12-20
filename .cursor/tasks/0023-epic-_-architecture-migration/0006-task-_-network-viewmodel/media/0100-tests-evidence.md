# 0100 — TESTS: представление сетей и состояний прогона (VM-01, VM-02)

**Этап:** TESTS (остановка до ревью Grok `grok-0100-tests-01.md`).  
**Предшественник:** [0005 closure](../0005-task-_-network-navigation/media/0005-task-closure-summary.md).

## Покрытие ID

См. [tests-id-map-0100.md](./tests-id-map-0100.md).

## Публичный контракт (зафиксирован тестами)

- `src/modules/network-presentation/application/index.mjs` — заглушка до IMPLEMENTATION:
  - `buildNetworkPanelSnapshot(input)` — снимок `{sessionId, version, runState, tick, groups}`; коды ошибки через `NETWORK_PRESENTATION_STUB_MARKER`.

Эталон независим от модуля: `test/fixtures/viewmodel/snapshot-oracle.mjs` (reference поведения network-panel: partition, bundleNetwork, annotateChannels, подписи вкладов).

Фикстуры сценариев: `test/fixtures/viewmodel/scenarios.mjs` (pub03 B/C, crude-oil, mux/mixer, pub02 zero/empty/none).  
Harness: `test/fixtures/viewmodel/harness.mjs` (compile, launch, `presentationInput`).

## Реестр 0002

`dev/runner-test-registry.mjs` — область `network-panel` для `test/viewmodel/network-viewmodel.test.mjs`.

## Согласованность

| Область | Сверка |
|---|---|
| PUB-02 / `channel-values-oracle` | VM-02.01 использует те же `pub02ZeroSumBaseline` и `pub02EmptyNetworkBaseline`: ноль `0` с вкладами ±1; пустая сеть без строки `signal-A` — совместимо с PUB-02.01 |
| `signal-contributors` (пилот) | Подписи вкладов `Test1`/`Test2` и итог `0` — те же сценарии pub02; перенос на ViewModel, не дубль браузерного теста |
| Одноимённые `green_1` | VM-01.01 согласован с PUB-03 / unit signal-contributors: ключи разделов не смешиваются |

Противоречий при одинаковых входах не выявлено.

## CLI

```sh
./dev/f-logic test:select --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs --list
```

Список: 3 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/module/publications.test.mjs \
  --file test/contract/publication-keys.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **20 pass / 4 fail** |
| VM-01.01 … VM-02.02 | `network presentation snapshot не реализован (этап IMPLEMENTATION 0006/0100)` |
| Журнал | [network-viewmodel-red.log](./network-viewmodel-red.log) |
| Регрессия 0004 | `publication-keys` + `publications` — 18/18 pass |

Контроль заглушки: отдельный тест на `NETWORK_PRESENTATION_STUB_MARKER` — **pass**.

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0006-task-_-network-viewmodel/0100-snapshot.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/viewmodel/network-viewmodel.test.mjs \
  --include test/fixtures/viewmodel \
  --include src/modules/network-presentation/application/index.mjs \
  --include dev/runner-test-registry.mjs
```

`sha256` preview: `560a408f7f443b8d023436519677c931e71c15d12e96062106287b0fa510acd2` (7 файлов). Сохранение манифеста — после `grok-0100-tests-01.md` PASS.

## Пути для манифеста управляющего

- `test/viewmodel/network-viewmodel.test.mjs`
- `test/fixtures/viewmodel/expected.mjs`
- `test/fixtures/viewmodel/harness.mjs`
- `test/fixtures/viewmodel/scenarios.mjs`
- `test/fixtures/viewmodel/snapshot-oracle.mjs`
- `src/modules/network-presentation/application/index.mjs`
- `dev/runner-test-registry.mjs`

Продуктовая реализация на IMPLEMENTATION: `buildNetworkPanelSnapshot` и перенос логики из `network-panel.js` / `channel-view.js`; DOM — 0007.