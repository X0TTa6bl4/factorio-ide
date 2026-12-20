# 0200 — TESTS: действия стенда и журнал (CAT-02, CAT-03)

**Этап:** TESTS (остановка до ревью Grok `grok-0200-tests-01.md`).  
**Предшественник:** [0100](./0100-catalog-mount.md) PASS (`grok-0100-tests-01` + `grok-0100-implementation-01`).

## Покрытие ID

См. [tests-id-map-0200.md](./tests-id-map-0200.md).

## Публичный контракт (расширение 0100)

`window.__flNetworkCatalogTest` дополняется:

| Метод / поле | Назначение |
|---|---|
| `readUiProbe()` | Как в isolated host: scrollTop, фокус (`activeSourceJump`, `activeDisclosure`, `focusExternal`), `groupsOpen`, `primaryValue` |
| `rememberAnchors(keys)` / `anchorsAlive(keys)` | Стабильность узлов DOM при patch/setData |
| `applyOneValuePatch()` | One-value patch overview (как UI-02.01) → `{ ok, status }` |
| `applyFullRefresh()` | Свежий снимок той же сессии с value 7 → `{ ok, status }` |
| `deleteActiveContribution()` | Patch удаления активного вклада (как UI-02.02, без add) |
| `readNavigateJournal()` | Массив payload `onNavigate` в порядке действий пользователя |
| `readLayoutJournal()` | Массив payload `onLayoutChange` только от пользователя |
| `resetJournalAccumulators()` | Сброс внутренних журналов теста без очистки DOM-журнала |
| `readProbe()` | Дополнительно: `sessionId`, `version` (версия Presentation) |

UI стенда (`ui/components/network-connections.html`):

| Элемент | Назначение |
|---|---|
| `[data-network-catalog-fixture="dual-bindings"]` | Снимок с двумя привязками одного события (`b_out`, `b_in`) |
| `[data-network-catalog-command="add-remove"]` | Patch add-remove (сосед red_1) |
| `[data-network-catalog-command="clear-journal"]` | Очистка журнала без изменения панели |
| `[data-network-catalog-command="reset"]` | Подтверждённый сброс: overview, новая сессия, v1, пустые журналы |
| `[data-network-catalog-journal]` / `[data-network-catalog-journal-entry]` | Видимый журнал (текст, экранирование HTML) |
| `[data-network-catalog-journal-label]` | Подпись, включаемая в строки журнала |
| `[data-network-catalog-external-focus]` | Фокус вне панели (`id` для `focusExternal` в probe) |

Формат строки navigate (oracle): `test/fixtures/network-catalog/actions-oracle.mjs` → `formatCatalogNavigateLine`. С подписью поля: `expectedDualBindingJournalLinesWithLabel` (rev.02, см. [0200-tests-evidence-r02.md](./0200-tests-evidence-r02.md)).

Согласованность: UI-02.01/02.02, UI-04.01 (navigate), UI-07.02 (next-session) — те же patch/сессии; каталог проверяет обёртку стенда и видимый журнал.

## Добавлено / изменено

| Файл | Назначение |
|---|---|
| `test/integration/network-catalog.test.mjs` | CAT-02.01…03.02; CAT-01 без изменения ожиданий |
| `test/fixtures/network-catalog/actions-oracle.mjs` | dual-binding снимок, patch удаления вклада, формат журнала |
| `test/fixtures/network-catalog/harness.mjs` | Playwright: viewport, probe, команды стенда, журнал |
| `test/fixtures/network-catalog/expected.mjs` | `CAT_02_VIEWPORTS` |

Продукт (`network-catalog-stand.mjs`, HTML) без доработки 0200 — ожидаемый RED.

## CLI

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs --list
```

3 файла, **39** тестов (7 + 23 + 9), без дублей.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **35 pass / 4 fail** (39 тестов, 3 файла) |
| CAT-02.01, CAT-02.02 | `readUiProbe is not a function` — нет API действий стенда |
| CAT-03.01, CAT-03.02 | Timeout: нет кнопки `dual-bindings` и журнала |
| Регрессия | CAT-01.01…01.02 **pass**; `network-widget` 21/21; `projection-versions` 9/9 |
| Журнал | [network-catalog-red-0200-tests-r01.log](./network-catalog-red-0200-tests-r01.log) |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0008-task-_-interactive-ui-catalog/0200-catalog-actions.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/network-catalog.test.mjs \
  --include test/fixtures/network-catalog \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `f13bdff6310ebd8141b133fc16bd566dcfa3df420a9d611a84b33d95b919ec54` |
| Файлов | 6 |
| `save` | После `grok-0200-tests-01.md` PASS — та же `--include`, `--review 1` |

Коммит не выполнялся.