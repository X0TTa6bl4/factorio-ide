# 0300 — TESTS rev.01

**Этап:** TESTS (остановка до ревью Grok `grok-0300-tests-01.md`).  
**Предшественник:** [0200-tests-evidence-r02.md](./0200-tests-evidence-r02.md) (манифест sha `7f51d14…`, продукт 39/39).

## Содержательные изменения

| Файл | Изменение |
|---|---|
| `test/integration/network-catalog.test.mjs` | **CAT-04.01**, **CAT-04.02** |
| `test/fixtures/network-catalog/import-oracle.mjs` | Канонический `/ui/widgets/network-panel/index.mjs`; разбор isolated и stand source |
| `test/fixtures/network-catalog/a11y-harness.mjs` | Структура документа, singleton панели, клавиатура стенда |
| `test/fixtures/network-catalog/harness.mjs` | `destroyCatalogStand`, `remountCatalogStand`, `readNetworkPanelModuleUrl`, навигация по якорю |
| `test/fixtures/network-catalog/expected.mjs` | `CATALOG_SIBLING_PREVIEW_ID`, `NETWORK_PANEL_MODULE_URL` |
| `ui/tests/check.mjs` | Цикл `#network-connections-preview` для `/ui/` и `/factorio-ide/ui/`, 390/1440, axe (factorio), клавиатура |

Без изменений: `dev/runner-test-registry.mjs`, `actions-oracle.mjs`, `catalog-oracle.mjs`.

## Контракт probe (ожидается на IMPLEMENTATION)

| Метод | Назначение |
|---|---|
| `readNetworkPanelModuleUrl()` | Путь импорта панели, совпадающий с isolated |
| `destroyStand()` | `panel.destroy()`, снятие DOM, `{ ok: true }` |
| `remountStand()` | Повторный монтаж стенда, новый `instanceId` |
| `readStandLifecycle()` | `{ mounted, panelAlive, lastDestroyedInstanceId }` |

## Покрытие ID

[tests-id-map-0300.md](./tests-id-map-0300.md)

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Срез | Результат |
|---|---|
| Всего | **48/49** (17 contract + 8✔/1✖ catalog + 23 widget) |
| RED | **CAT-04.01** — `readNetworkPanelModuleUrl` → `null` (нет API probe) |
| GREEN | CAT-01…03, CAT-04.02, widget, projection-schema, projection-versions |
| Журнал | [network-catalog-red-0300-tests.log](./network-catalog-red-0300-tests.log) |

## Аудит CAT-04.02 (`ui/tests/check.mjs`)

```sh
docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v "$(mktemp -d):/artifacts" f-logic-ui-check:1.56.1
```

Пробный прогон образа `f-logic-ui-check:1.56.1` (2026-12-20): **FAIL** — `TimeoutError` в `check.mjs` на `waitForFunction` (строка ~85, `data-ui-ready` на первом проходе `/ui/index.html`). После стабилизации каталога и IMP probe — повторить; ожидаются скриншоты `network-connections-390.png`, `factorio-network-connections-1440.png` и axe JSON.

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0008-task-_-interactive-ui-catalog/0300-catalog-accessibility.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/network-catalog.test.mjs \
  --include test/fixtures/network-catalog \
  --include ui/tests/check.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `ce1a4ffbc9f33674fa05e567f180540a5baaec112cd84fadd5cef15cb757f607` |
| Файлов | 9 |
| `save` | После `grok-0300-tests-01.md` PASS |

Коммит не выполнялся.