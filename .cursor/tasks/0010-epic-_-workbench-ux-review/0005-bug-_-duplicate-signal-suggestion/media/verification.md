# Проверка 0005

Дата прогона: 2026-12-04. Образ `f-logic-dev:1.56.1`, Node из образа. Команды выполнены в Docker от пользователя хоста, каталог смонтирован в `/workspace`. Коммит не создавался.

## Прогоны

| Команда | Результат |
|---|---|
| `node --test` для `inline-completion.test.mjs`, `config-structure.test.mjs` и `guide-samples.test.mjs` | 36 прошло, 0 падений, `duration_ms` 319. Регрессия принятия `false`, прежние структурные вставки и примеры руководства |
| `node --test --test-name-pattern "принятие false не открывает подсказку уже заданного signal"` для `case-completion.test.mjs` | 1 прошёл, 0 падений, `duration_ms` 1101. В браузере меню `false` закрывается, `signal_clock` остаётся один раз; Ctrl+Space в значении `signal` снова показывает `Signal.Signals.signal_clock` |

Полный `test:full` не запускался.

## Что подтверждено

- Строка `when_true: [{ red: true, green: fal, signal: Signal.Signals.signal_clock }]` после принятия `false` становится `green: false, signal: Signal.Signals.signal_clock`. Поле `signal` одно. Каретка стоит перед запятой, `reopen` равен `false`.
- В редакторе тот же набор: после Enter меню подсказок закрыто, текст совпадает с ожидаемой строкой.
- Каретка внутри `signal_cl` и Ctrl+Space открывают пункт `Signal.Signals.signal_clock`.
