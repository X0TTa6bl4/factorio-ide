# Проверка задачи 0007

SHA: `1d917dedb5a3832805b1e17354ba436df3b30924` (база ветки до локальных правок) + незакоммиченные изменения `src/event-editing.js`, `test/unit/editor/event-editing.test.mjs`.

## Unit

```sh
./dev/f-logic test
```

- exit code: `0`
- pass: `658`, fail: `0`

Файл `test/unit/editor/event-editing.test.mjs` — новый кейс «многострочные блоки переносят закрывающую скобку и цепочки else» (пример `} else {`, вложенный `if`, объекты/деструктуризация, `try/catch`, пустой блок, незавершённый ввод).

## Browser

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test test/browser/events-editor-ui.test.mjs
```

- exit code: `0`, pass: `9`, fail: `0`

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test test/browser/event-page.test.mjs
```

- exit code: `0`, pass: `21`, fail: `0`

## Производительность (чистый formatEventSource)

На том же 120-строчном стенде, что в 0006 (`test/browser/performance/editor-timing/pure-timing.mjs`), после правки логика остаётся синхронным проходом по токенам; отдельный регресс по миллисекундам в этой задаче не фиксировался — критерий 0006 уже закрыт.