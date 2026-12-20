# 0100 — TESTS: изолированный монтаж и раскладка (UI-01)

**Этап:** TESTS (остановка до ревью Grok `grok-0100-tests-01.md`).  
**Предшественник:** [0006 closure](../0006-task-_-network-viewmodel/media/0006-task-closure-summary.md).

## Покрытие ID

См. [tests-id-map-0100.md](./tests-id-map-0100.md).

## Публичный контракт (зафиксирован тестами)

- `ui/widgets/network-panel/index.mjs` — заглушка до IMPLEMENTATION:
  - `createNetworkPanel({ container, initialLayout, onLayoutChange, onNavigate })` → `{ setData, patch, destroy }`;
  - `NETWORK_WIDGET_STUB_MARKER` при вызове до реализации.
- Изолированный хост: `test/fixtures/network-widget/isolated.html` (fixtures 0006 через `networkPanelFixture`, без редактора).
- Хелперы: `test/fixtures/network-widget/harness.mjs`, ожидания DOM: `dom-oracle.mjs`.

Эталон раскладки — 0020/0008 и селекторы действующего `network-panel.js` / `editor-markup.js` (`fl-network-panel__*`, `fl-network-block__*`).

## Реестр 0002

`dev/runner-test-registry.mjs` — область `network-panel` и `executionProfile: browser` для `test/ui-component/network-widget.test.mjs`.

## Согласованность

| Область | Сверка |
|---|---|
| VM-02.01 / `zero-total` fixture | UI-01.02 требует `0` числом и вклады ±1 — совместимо с VM-02.01 и PUB-02 |
| `signal-contributors` (пилот) | Ноль и независимые раскрытия перенесены на изолированный виджет, не дубль E2E |
| Редактор | Тесты не используют `#live-signals` редактора; только production-вход виджета |

Противоречий при одинаковых фикстурах `overview` / `zero-total` не выявлено.

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs --list
```

Список: 3 файла, без дублей.

## RED (ожидаемая причина)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **19 pass / 3 fail** (22 теста, 3 файла) |
| UI-01.01 … UI-01.03 | mount/setData: `network panel widget не реализован (этап IMPLEMENTATION 0007/0100)` |
| Журнал | [network-widget-red-r01.log](./network-widget-red-r01.log) |
| Регрессия 0006 | `projection-schema` + `network-viewmodel` — 17/17 pass |

Контроль заглушки и реестр — **pass**.

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/expected.mjs`
- `test/fixtures/network-widget/harness.mjs`
- `test/fixtures/network-widget/dom-oracle.mjs`
- `test/fixtures/network-widget/isolated.html`
- `ui/widgets/network-panel/index.mjs`
- `src/modules/network-presentation/fixtures/index.mjs` (read-only входы фикстур)
- `dev/runner-test-registry.mjs`

Продуктовая реализация на IMPLEMENTATION: `ui/widgets/network-panel/` (монтаж, DOM, стили); снимок — контракт 0006.