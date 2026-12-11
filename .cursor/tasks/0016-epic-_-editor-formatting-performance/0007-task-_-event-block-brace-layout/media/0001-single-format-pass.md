# Fix-up 0001 · один проход у границы блока

База ветки: `1d917dedb5a3832805b1e17354ba436df3b30924` + локальные правки (коммит не создавался).

## Воспроизведение до исправления

Минимальный ввод `if (ready) {\n\twork() }\n`, два вызова `formatEventSource` подряд:

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --input-type=module -e "
import { formatEventSource } from './src/event-editing.js';
const raw = 'if (ready) {\\n\\twork() }\\n';
const f1 = formatEventSource(raw, { start: 0, end: 0 });
const f2 = formatEventSource(f1.text, f1);
console.log(JSON.stringify({ f1: f1.text, f2: f2.text, idempotent: f1.text === f2.text }));
"
```

- exit code: `0`
- `f1`: `"if (ready) {\n\twork() \n}\n"` (пробел перед переносом закрывающей скобки)
- `f2`: `"if (ready) {\n\twork()\n}\n"`
- `idempotent`: `false`

## Исправление

`src/event-editing.js` — при переносе закрывающей `}` диапазон замены: от конца строкового содержимого до позиции скобки (включая горизонтальные пробелы на границе), одной вставкой `\n` + отступ заголовка.

## Unit

```sh
./dev/f-logic test
```

- exit code: `0`
- pass: `659`, fail: `0`

Целевой кейс: `test/unit/editor/event-editing.test.mjs` — «границы многострочного блока форматируются за один проход» (матрица из fix-up: пробелы, `else`, вложенность, каретка/выделение, идемпотентность).

## Browser

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/events-editor-ui.test.mjs test/browser/event-page.test.mjs
```

- exit code: `0`
- pass: `32`, fail: `0`

Новые кейсы: «пробел перед переносимой скобкой не требует второго форматирования» (кнопка + `Control+Alt+KeyL`, одна запись `input`, undo/redo).

## После исправления

Повтор того же скрипта воспроизведения:

- `f1` и `f2`: `"if (ready) {\n\twork()\n}\n"`
- `idempotent`: `true`