# 0401 IMPLEMENTATION — итерация 18 (после TESTS PASS review 6)

Манифест **не менялся**: review 6, SHA256 `e912d3881baf95a8da65b153031bacd0603d043b055dae883d7257000e9dba1c`, `check` ok, 35 файлов. Утверждённые тесты не правились. Продукт в этой итерации не менялся: панель на `/` уже рисуется после публикации, `deferBareRootPanelPaint` отсутствует.

Решение архитектора 22.12.2026: на `/` без своего черновика — `CONFIGURATION_EXAMPLE`; после анализа до Play панель показывает `red_1`; чужой ключ не влияет.

## Блокеры grok-0401-implementation-03

| ID | Статус | Суть | Доказательство |
|---|---|---|---|
| **E01 / I06** | **снят** | Прежний конфликт I04 (`red_1` до Play) и I06 (`networkCount === 0`) закрыт на TESTS. Живой I06 ждёт шесть пунктов 0400 и видимый `red_1`, без `networkCount === 0`. | [iter18-i06.log](./contract/iter18-i06.log), [iter18-full-green.log](./contract/iter18-full-green.log) |
| **I04** | **снят, повтор GREEN** | На `/` и `/factorio-ide/` без своего черновика до Play панель показывает `red_1`. | [iter18-i04.log](./contract/iter18-i04.log) |
| **I03** | **без регрессии** | CUT-02.01 и четыре T03 Chromium GREEN. | [iter18-cut-02-01-t03.log](./contract/iter18-cut-02-01-t03.log) |

## Профиль

Рабочий: production, Worker включён, debounce 1000 мс, если сценарий не задаёт иное. BG-READY.01 удерживает доставку B на границе транспорта. Стенд: отдельная копия, `EDITOR_TIMING_REPS=1`, оба режима 1000/0, Worker включён.

## Выборка §1

Команды: `./dev/f-logic --timeout … test:select …`. Перед каждым запуском `docker ps --no-trunc` пуст.

| Строка | Лимит | Длит. | Исход | Лог |
|---|---:|---:|---|---|
| `test/unit/analysis-worker-surfaces.test.mjs` | 120 с | 1 с | 24/24 GREEN | [logs/iter18-s1-unit-surfaces.log](./logs/iter18-s1-unit-surfaces.log) |
| `test/integration/runner-browser.test.mjs` | 300 с | 1 с | 2/2 GREEN | [logs/iter18-s1-runner-browser.log](./logs/iter18-s1-runner-browser.log) |
| BG-01 | 300 с | 2 с | GREEN | [logs/iter18-s1-bg-01.log](./logs/iter18-s1-bg-01.log) |
| configure-page «запуск, шаг и отказ ошибочной схемы» | 300 с | 2 с | GREEN | [logs/iter18-s1-configure-launch.log](./logs/iter18-s1-configure-launch.log) |
| combinator-run-index «метки видны только во время прогона…» | 300 с | 2 с | GREEN | [logs/iter18-s1-combinator-run-index.log](./logs/iter18-s1-combinator-run-index.log) |
| shared-run-cleanup «многосекционный прогон очищается тем же способом» | 300 с | 2 с | GREEN | [logs/iter18-s1-shared-run-cleanup.log](./logs/iter18-s1-shared-run-cleanup.log) |
| PAINT-04 Worker (настоящий) | 300 с | 1 с | GREEN | [logs/iter18-s1-paint-04-real.log](./logs/iter18-s1-paint-04-real.log) |

`--list` итогового GREEN: [logs/iter18-list.log](./logs/iter18-list.log) · 120 с · 1 с · код 0 · 15 файлов.

## Контрактные ID

| ID | Файл и имя | Исход | Лог |
|---|---|---|---|
| CUT-02.01 | `analysis-worker.test.mjs` · CUT-02.01 Chromium без fast | GREEN | [contract/iter18-cut-02-01-t03.log](./contract/iter18-cut-02-01-t03.log) · 300 с · 8 с |
| T03 ×4 | панель / диагностика / индекс / подсказки устарели (DOM) | GREEN | тот же лог |
| CUT-02.02 | незавершённый порт | GREEN | [contract/iter18-cut-02-02.log](./contract/iter18-cut-02-02.log) · 300 с · 4 с |
| BG-04 | незавершённый порт не обнуляет панель | GREEN | [contract/iter18-bg-04.log](./contract/iter18-bg-04.log) · 300 с · 4 с |
| CUT-02.03 | две быстрые правки с Worker | GREEN | [contract/iter18-cut-02-03.log](./contract/iter18-cut-02-03.log) · 300 с · 2 с |
| PAINT-04 | отложенный ответ + настоящий Worker | GREEN | [contract/iter18-paint-04.log](./contract/iter18-paint-04.log) · 300 с · 3 с |
| BG-READY.01 | открыть `/` и configure, старый ответ не завершает ожидание | GREEN, A отклонён | [contract/iter18-bg-ready-01.log](./contract/iter18-bg-ready-01.log) · 300 с · 4 с |
| BG-READY.02 | debounce 1000 и 0 мс | GREEN | [contract/iter18-bg-ready-02.log](./contract/iter18-bg-ready-02.log) · 300 с · 3 с |
| I06 контроль | пусто / фикстура / `red_1` | GREEN | [contract/iter18-i06.log](./contract/iter18-i06.log) · 300 с · 1 с |
| I06 | корень без draftKey pathname | GREEN, `red_1` до Play | тот же лог |
| I04 | корень показывает редактор, прогон и две сети одного сигнала | GREEN, `red_1` до Play | [contract/iter18-i04.log](./contract/iter18-i04.log) · 300 с · 5 с |

## Итоговый GREEN

`./dev/f-logic --timeout 1800 test:select` по 15 файлам 0401. Лимит 1800 с: сумма браузерных файлов выборки. Факт 142 с, код 0.

- пакет unit/module/contract/runner: 67/67
- пакет browser + integration Worker/ready: 73/73
- всего 140, fail 0, cancelled 0, skipped 0

Лог: [contract/iter18-full-green.log](./contract/iter18-full-green.log). В том же прогоне повторно GREEN: I04, I06, CUT-02.01–03, четыре T03, BG-READY.01/02, BG-01–05, все PAINT-04, полный `configure-page`.

## Стенд

Копия `/var/folders/v4/rp74fc2x2ts6lkpnr5b7nt640000gn/T/tmp.HIGa9O463O` ≠ рабочее дерево. `pwd` в контейнере `/workspace`. Образ `f-logic-dev:1.56.1`. Лимит `timeout --kill-after=10s 1800s`. Факт 8 с, код 0.

- фикстура `manyConstants(30)`
- `space@1000`, `space@0`, `port@1000`, `port@0` — ok
- режимы различимы: handler space 1945 / 240 мс, port 2184 / 252 мс
- `networkBlocksAfter` = 1, `networkBlocksAtLeastInitial` = true
- исторический `0020` `timing.json` SHA256 `273b8863a2ad29ccd052816a1f233885a15c6fb8c03d3c6de723d698778039b9` не изменился

Логи: [measurements/iter18-stand.log](./measurements/iter18-stand.log), [measurements/iter18-stand.meta](./measurements/iter18-stand.meta), [measurements/topology.V6bobg0w/run.log](./measurements/topology.V6bobg0w/run.log), [measurements/topology.V6bobg0w/timing.json](./measurements/topology.V6bobg0w/timing.json).

Сводка: [evidence/iter18-green.md](./evidence/iter18-green.md).

## Продуктовые правки ит.18

Нет. `pages/`, `src/` и утверждённые тесты не менялись.

## Закрытие

Локальный GREEN 0401 достигнут. На момент этой записи закрытие ещё ждало ревью. После IMPLEMENTATION PASS [grok-0401-implementation-04.md](./reviews/grok-0401-implementation-04.md) и подтверждения управляющего 0401 и 0400 закрыты. Корень 0009 остаётся в работе. К 0500 не переходили.
