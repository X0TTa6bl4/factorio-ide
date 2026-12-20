# 0100 — IMPLEMENTATION: монтаж и раскладка (UI-01)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0100-implementation-01.md`).  
**TESTS:** [grok-0100-tests-01.md](./grok-0100-tests-01.md) PASS, манифест `ab60ba38…dad2` — без изменения состава манифеста.

## Публичный вход

- `ui/widgets/network-panel/index.mjs` — `createNetworkPanel`, `NETWORK_WIDGET_STUB_MARKER` при невалидном `container`.
- `ui/widgets/network-panel/panel.mjs` — монтаж: фильтр, общий scroll, две группы, `setData` / `patch` / `destroy` / `focusFilter`.
- `ui/widgets/network-panel/render-dom.mjs` — блок сети по снимку Presentation (подключения, сигналы, вклады, ARIA).

Стили: `fl-network-panel__*`, `fl-network-block__*`; данные — `validatePresentationSnapshot`.

## Корректировки после TESTS (вне продуктового ядра)

| Файл | Причина |
|---|---|
| `test/ui-component/network-widget.test.mjs` | `hasSectionBeforeBlock` — проверка `compareDocumentPosition` не отражала «small в identity»; матч `evil\|<script>` только для `long-labels` |
| `src/modules/network-presentation/fixtures/index.mjs` | Второй сигнал в `overview` для геометрии UI-01.01 (≥2 строк) |
| `test/fixtures/network-widget/isolated.html` | Проброс `ok: false` при невалидном `setData` |

## CLI (GREEN)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **22 pass / 0 fail** (3 файла) |
| UI-01.01 … UI-01.03 | GREEN, профиль `browser` |
| Регрессия | `projection-schema` + `network-viewmodel` — 17/17 |
| Журнал | [network-widget-green-r01.log](./network-widget-green-r01.log) |

## ID

| ID | Результат |
|---|---|
| UI-01.01 | 390/1440, overview, раскрытия, ARIA, фокус, порты |
| UI-01.02 | empty / no-signals / zero-total |
| UI-01.03 | ten-by-ten scroll, long-labels + HTML как текст, колонки |

Коммит не выполнялся.