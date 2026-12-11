# Проверка fix-up 0004 — склейка и отступы за один проход

SHA: `5e40da1abf6ec59629625ad5a73c63855d6dcb8c` + незакоммиченные правки `src/event-editing.js`, тесты.

## Красные примеры до правки

Локальный зонд `formatEventSource` на снимке до исправления:

| Дефект | Первый вызов | Второй вызов |
|---|---|---|
| Вложенная склейка `{` | `\t\tif (ready) \t\t{` — между `)` и `{` табуляция | `\t\tif (ready) {` |
| Продолжение `else` | `\t\t} \t\telse {` | `\t\t} else {` |
| Многострочный `work(` | аргументы на `\t\t`, ожидалось `\t\t\t` | без изменения (уже «стабильно» неверно) |
| Уже оформленный `work(\n\t\t\ta,…)` | сдвиг аргументов влево на `\t\t` | идемпотентно |

Причина: пересекающиеся правки «склейки» и выравнивания префикса строки в одном диапазоне; глубина отступа считала открытые `(` вместе с блоками.

## Исправление

- Пометки `skipIndentAt` / `joinedBraceOpens` / `joinedContinuations` в `collectBraceLayoutEdits` отключают лишний префикс и дублирующую пробельную правку после структурной склейки.
- Глубина строк внутри `(` / `[` добавляется только когда вершина стека — `)` или `]`, чтобы тело стрелочного callback и блоки не получали лишний уровень от внешнего вызова.

## Unit

```sh
./dev/f-logic test
```

- exit code: `0`
- pass: `667`, fail: `0`
- новый тест: «склейка вложенных блоков и отступы аргументов за один проход»

## Browser

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test test/browser/events-editor-ui.test.mjs test/browser/event-page.test.mjs
```

- exit code: `0`, pass: `32`, fail: `0`
- сценарий «пробел перед переносимой скобкой…» расширен: вложенные `if (ready)\n{…}` и `}\n else {` + второе форматирование без нового `input`

## Стенд 120 строк (чистый formatEventSource)

Фикстура `eventSource(20)` — 120 строк, как в smoke матрицы.

```sh
docker run --rm … node -e "
  import { eventSource, lineCount } from './test/browser/performance/editor-timing/fixtures.mjs';
  import { measurePureEvents } from './test/browser/performance/editor-timing/pure-timing.mjs';
  const r = measurePureEvents(eventSource(20), 20);
  console.log(lineCount(eventSource(20)), r.format);
"
```

- lines: `120`
- format median: **1.1 ms**, max: **10.3 ms** (прогрев + 20 итераций)

Сравнение с [0002-multiline-block-layout.md](./0002-multiline-block-layout.md): median ~1.0 ms — без регресса порядка величины.

## Совместимость с 0003

Сценарии «самостоятельный блок не склеивается…» и ASI `return` — в составе unit-файла, зелёные.