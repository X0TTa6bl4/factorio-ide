# 0100 TESTS — карта ID → тест

| ID | Файл | Имя теста | Наблюдаемое свойство |
|---|---|---|---|
| UI-01.01 | `test/ui-component/network-widget.test.mjs` | `UI-01.01 — на пустой странице при 390 и 1440 px overview…` | Изолированный mount `overview`; обе группы открыты; раскрытия сети/сигнала кликом и клавиатурой; ARIA и фокус; геометрия при раскрытии слева/справа; 390 и 1440 px |
| UI-01.02 | тот же | `UI-01.02 — empty, no-signals, zero-total…` | Последовательный `setData`: пустая панель, прочерк без сигналов, `0` с вкладами ±1 |
| UI-01.03 | тот же | `UI-01.03 — ten-by-ten и long-labels…` | 10+10 в одной сети; общий scroll; колонки/край/числа; HTML в подписи как текст; без overflow документа |
| (реестр) | тот же | `реестр 0002 — network-widget…` | Область `network-panel`, уровень `ui-component`, профиль `browser` |
| (контроль) | тот же | `контроль заглушки — createNetworkPanel…` | `NETWORK_WIDGET_STUB_MARKER` до IMPLEMENTATION |
| (вход) | `src/modules/network-presentation/fixtures/index.mjs` | fixture `overview` | Второй сигнал в локальной сети (UI-01.01: ≥2 строк, сдвиг при раскрытии) |

## Перенос из реестра (pilot-test-inventory)

| Исходный кейс | Новый ID |
|---|---|
| `signal-contributors` · подключения green_1 и signal-A независимо | UI-01.01 (геометрия и одновременные раскрытия) |
| `signal-contributors` · итог 0 и вклады ±1 | UI-01.02 (`zero-total` + fixtures 0006) |
| `global-section-ui` · прокрутка и 390 px | UI-01.03 (scroll, overflow, ширины) |