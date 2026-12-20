# 0100 — TESTS: живой стенд каталога (CAT-01)

**Этап:** TESTS (остановка до ревью Grok `grok-0100-tests-01.md`).  
**Предшественник:** [0007 closure](../0007-task-_-network-widget/media/0007-task-closure-summary.md).

## Покрытие ID

См. [tests-id-map-0100.md](./tests-id-map-0100.md).

## Публичный контракт (зафиксирован тестами)

Живой стенд в `#network-connections-preview` обязан выставить `window.__flNetworkCatalogTest`:

| Метод / поле | Назначение |
|---|---|
| `ready === true` | Стенд смонтирован, панель 0007 внутри preview |
| `readProbe()` | `{ instanceId, fixtureName, localNetworkKey, globalNetworkKey, pending, setDataInvocations, recoveryCount }` |
| `readStandStatus()` | Текст ошибки для пользователя (после gap/invalid) |
| `readForbiddenRequests()` | Дополнительный журнал запрещённых обращений (опционально) |
| `injectPatch(patch)` | Проброс patch в панель каталога; возвращает `{ status, ok? }` как UI-тесты |
| `preparePatchBaseline(snapshot)` | Поднять версию/данные для сценария gap (overview v2) |

UI стенда (кнопки, статус):

- Кнопки фикстур: `#network-connections-preview [data-network-catalog-fixture="<name>"]` для имён из `NETWORK_PANEL_FIXTURE_NAMES` (шаг CAT-01: `overview`, `empty`, `no-signals`, `zero-total`, `ten-by-ten`, `long-labels`).
- Панель: `#network-connections-preview .fl-network-panel` (не `fl-network-block-demo`).

Ожидания DOM — `test/fixtures/network-catalog/catalog-oracle.mjs` (независимо от алгоритма виджета; фикстуры 0006 через `networkPanelFixture`).

Запрет фоновых контуров: в тесте guards на `Worker` и XHR к worker/topology/project/simulation; `readForbiddenCatalogRequests` должен оставаться пустым.

## Реестр 0002

`dev/runner-test-registry.mjs` — область `network-panel` и `executionProfile: browser` для `test/integration/network-catalog.test.mjs`.

## Согласованность

| Область | Сверка |
|---|---|
| UI-01.02 / UI-01.03 | Те же фикстуры и счётчики (empty, no-signals, zero-total, ten-by-ten, long-labels); каталог проверяет переключение на одном экземпляре, не дублирует геометрию 390/1440 |
| UI-03.01 / UI-03.02 | Те же `patchBaseGapAtV2` и `invalidPatchBadSignalField`; каталог добавляет восстановление стенда одним `setData` и видимый статус |
| Изолированный виджет | Разные входы: `/ui/index.html#network-connections-preview` vs `isolated.html`; при одинаковых фикстурах ожидания DOM согласованы |

Противоречий при одинаковых снимках не выявлено.

## CLI

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs --list
```

Список: 3 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/integration/network-catalog.test.mjs \
  --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **22 pass / 2 fail** (24 теста, 3 файла) |
| CAT-01.01, CAT-01.02 | `Timeout 60000ms` в `catalogStandReady`: нет `__flNetworkCatalogTest.ready` и `.fl-network-panel` (статический `network-connections.html`) |
| Журнал | [network-catalog-red-0100-tests-r01.log](./network-catalog-red-0100-tests-r01.log) |
| Регрессия | `network-widget` 21/21, `projection-schema` 8/8 |

Реестр 0002 для catalog — **pass**.

## Манифест (preview review 1)

SHA256: `4e2d1e4b7575732835b83490689502a3fc7fb68024512f9b4594a231a366319c`

Входы: `test/integration/network-catalog.test.mjs`, `test/fixtures/network-catalog/` (3 файла), `dev/runner-test-registry.mjs`.

## Пути для управляющего

См. preview выше. Продукт на IMPLEMENTATION: замена demo в `ui/components/network-connections.html`, монтаж стенда из `ui/widgets/network-panel/`, probe API, подключение в `catalog.js` / модуль стенда.