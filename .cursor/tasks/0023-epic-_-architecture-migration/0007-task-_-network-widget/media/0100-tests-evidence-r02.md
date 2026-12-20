# 0100 — TESTS rev.02 (0100-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0100-tests-02.md`).  
**Причина:** [grok-0100-implementation-01.md](./grok-0100-implementation-01.md) CHANGES_REQUIRED — правки frozen tests/fixtures на IMP вынесены в TESTS.  
**Предшественник rev.01:** sha `ab60ba38d228ed0df53dab745ae6274701a17de6e8c99bcc003a7517a583dad2` ([grok-0100-tests-01.md](./grok-0100-tests-01.md)).

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/ui-component/network-widget.test.mjs` | `hasSectionBeforeBlock` — признак `small` в `.fl-network-block__identity`, не `compareDocumentPosition`; probe HTML (`evil\|<script>`) только в ветке `long-labels` |
| `test/fixtures/network-widget/isolated.html` | При невалидном `setData` — `destroyPanel`, ответ `{ ok: false, error }` (раньше мог остаться пустой host без явного `ok`) |
| `src/modules/network-presentation/fixtures/index.mjs` | В `overview` второй сигнал `copper_1` в локальной сети — ≥2 строк для геометрии UI-01.01 (сдвиг следующих при раскрытии сигнала); регрессия VM/schema **17/17** без изменений |

`test/fixtures/network-widget/dom-oracle.mjs`, `harness.mjs`, `expected.mjs` — без изменений относительно rev.01 манифеста.  
`ui/widgets/network-panel/index.mjs` — снова **заглушка** (`NETWORK_WIDGET_STUB_MARKER`).  
Реализация `panel.mjs` / `render-dom.mjs` остаётся в репозитории **вне манифеста** для IMPLEMENTATION r02 (подключается из `index.mjs` после TESTS PASS).

## Публичный контракт

- `createNetworkPanel` → `NETWORK_WIDGET_STUB_MARKER` до IMPLEMENTATION r02.
- Изолированный хост и oracle — как [0100-tests-evidence.md](./0100-tests-evidence.md).

## Покрытие ID

См. [tests-id-map-0100.md](./tests-id-map-0100.md).

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs --list
```

Список: 3 файла, 22 теста, без дублей.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **19 pass / 3 fail** (22 теста, 3 файла) |
| UI-01.01 … UI-01.03 | `mount.*: network panel widget не реализован (этап IMPLEMENTATION 0007/0100)` через `isolated.html` (`ok: false`) |
| Журнал | [network-widget-red-r02.log](./network-widget-red-r02.log) |
| Регрессия 0006 | `projection-schema` + `network-viewmodel` — **17/17** |
| RED-контроль заглушки | **pass** (`контроль заглушки — createNetworkPanel…`) |
| Реестр 0002 | **pass** |

## Манифест rev.02 — preview

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0100-mount-layout.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include src/modules/network-presentation/fixtures/index.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `7d67b5c8eb2f5ca0e3f47ae66c12e67b391ef39cf2aad8640737be2ee3c975bd` |
| Файлов | 8 (+ `src/modules/network-presentation/fixtures/index.mjs` к rev.01) |

**save** после `grok-0100-tests-02.md` PASS:

```sh
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 2 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include src/modules/network-presentation/fixtures/index.mjs \
  --include dev/runner-test-registry.mjs
```

(Сейчас `save` отклонён: нет сводки `grok-0100-tests-02.md`.)

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/expected.mjs`
- `test/fixtures/network-widget/harness.mjs`
- `test/fixtures/network-widget/dom-oracle.mjs`
- `test/fixtures/network-widget/isolated.html`
- `ui/widgets/network-panel/index.mjs`
- `src/modules/network-presentation/fixtures/index.mjs`
- `dev/runner-test-registry.mjs`

IMPLEMENTATION r02 (после TESTS PASS): подключить `mountNetworkPanel` из `index.mjs`; `check` не должен менять файлы выше.