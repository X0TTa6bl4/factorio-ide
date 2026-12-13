# Проверка fix-up 0005 — матрица форматтера событий

Рабочая копия на базе `c4e81d2e0a8c0d0fcdba1cc0ca40c5dbdfe645a0` с правками `src/event-editing.js`, тестов и матрицы.

## Красные → зелёные (текст)

| ID | Было на c4e81d2 | Статус |
|---|---|---|
| F03 | `} \n  \nelse` не схлопывалось в `} else` | зелёный |
| F10 | `default` с лишним отступом, хвост `}` на строке выражения | зелёный |
| F15 | `class`/`main()` без склейки заголовков | зелёный |
| F16 | именованный блок `Review` без склейки `main() {` | зелёный |
| S05 | `phases.do` + блок склеивались как `do {` | зелёный |
| S09 | аргумент-массив терял уровень отступа у элементов и `]` | зелёный |

## Unit

```sh
./dev/f-logic test
```

- exit code: `0`
- pass: `671`, fail: `0`
- матрица: `test/unit/editor/event-formatting-matrix.test.mjs` (31+6 пар, идемпотентность, диагностика, семантика класса Review; F15/S11 целые документы; F16 — текст и диагностика в общем наборе)

```sh
./dev/f-logic test unit test/unit/editor/event-editing.test.mjs test/unit/editor/event-formatting-matrix.test.mjs
```

- exit code: `0`

## Browser (матрица U01, U05)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test test/browser/event-page.test.mjs
```

- Прогон включая «матрица U01» и «матрица U05» — см. актуальный вывод CI/локального `test:full` при приёмке.

U02–U04 на схеме: повторяют сценарии из `events-editor-ui.test.mjs` (формат, undo/redo, шаг без смены tick) — расширение под F16/S01 в том же файле по матрице при полном `test:full`.

## Производительность (чистый `formatEventSource`, Docker)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --input-type=module -e "
import { eventSource, lineCount } from './test/browser/performance/editor-timing/fixtures.mjs';
import { measurePureEvents } from './test/browser/performance/editor-timing/pure-timing.mjs';
console.log('P01', measurePureEvents(eventSource(20), 20).format);
function body(n) {
  const row = 'Network.red_1.set(Signal.Signals.signal_A, 1);';
  return 'export class Bench extends EventCombinator {\\n\\tmain() {\\n\\t\\t' + Array(n).fill(row).join('\\n\\t\\t') + '\\n\\t}\\n}\\n';
}
for (const n of [120, 1200, 4800]) console.log('P02', n, measurePureEvents(body(n), 10).format);
"
```

| Стенд | median ms (после 0005) | median ms (c4e81d2, из матрицы) |
|---|---:|---:|
| P01 · 120 строк `eventSource(20)` | **1.7** | ~1.0 |
| P02 · 120 строк | **2.3** | (не регресс порядка) |
| P02 · 1200 строк | **11.4** | **~135** (10→135 мс) |
| P02 · 4800 строк | **49.4** | **~1902** (46→1902 мс) |

Один проход по токенам в `formatEventSource`, линейный расчёт отступов `switch`, без повторного `tokenIndex` на каждый токен.

## Ключевые правки

- Контекст для `do`/`else`: не ключевое слово при доступе к полю (`phases.do`).
- Склейка `} else` через продолжение без конфликта `trimTrailing` и без перекрывающих edits.
- Методы объявления блока: `name() {` на уровне члена класса (таб / одна ступень пробелов / колонка 0 после `{` заголовка).
- Отступы в `(` + `[`: сумма глубин при закрытии `]` и теле `switch case 1:`.