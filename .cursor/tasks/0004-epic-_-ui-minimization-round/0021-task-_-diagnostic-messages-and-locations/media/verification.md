# Проверка 0021

Дата: 2026-11-24. Контур: Docker-образ `f-logic-dev:1.56.1`, команды из `dev/README.md`.

## Unit

`docker run … f-logic-dev:1.56.1 node dev/commands.mjs test`

406 тестов, 0 падений. В том числе `test/unit/editor/diagnostic-messages.test.mjs`: цвет сети и два участка, маркер пропуска, повтор, неизвестное имя, каскад синтаксиса, опечатка только при одном близком имени.

## Browser

`node --test test/browser/configure-page.test.mjs test/browser/event-page.test.mjs` в том же образе.

Итоговый прогон: 34 теста, 0 падений.

Снимки выбранной ошибки `green_main` на красном порте:

- `diagnostic-wide.png` — широкий экран, волна под значением и строка статуса.
- `diagnostic-wide-list.png` — список: `Код · adder → red_input · строка 3, столбец 14` и «К месту».
- `diagnostic-narrow.png` — 390 px, тот же список без горизонтальной прокрутки документа.

## Что не делалось

Коммит и публикация не запрашивались. Полный `test:full` с покрытием c8 не запускался: unit-набор и браузерные configure/event прогнаны отдельно.
