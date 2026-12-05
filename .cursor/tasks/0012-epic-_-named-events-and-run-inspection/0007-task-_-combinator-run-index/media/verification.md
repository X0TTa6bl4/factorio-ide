# Проверка 0007

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/unit/project/combinator-index.test.mjs \
  test/unit/project/section-compile.test.mjs \
  test/unit/project/signal-contributors.test.mjs \
  test/unit/editor/configuration-editor.test.mjs
```

64 теста, 0 падений, `duration_ms` 472. Смешанный раздел даёт A1, D2, C3, следующий — C1. Лампа, событие и группа номер не занимают, селектор получает S. Шаг, шаг назад и сброс держат ту же карту; новый запуск строит другую; `retire` её снимает. Список вкладов получает тот же объект. Правка текста редактора карту убирает. Метка в слое подсветки не входит в текст и оставляет подчёркивание диагностики.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/combinator-run-index.test.mjs
```

1 тест, 0 падений, `duration_ms` 1925. До запуска меток нет. На паузе, шаге и шаге назад остаются A1, D2, C3. Метка стоит на строке `{`, не берёт фокус и не попадает в textarea, черновик и буфер копирования. После размера 20px, переноса и прокрутки она остаётся у той же скобки. Другой раздел показывает C1, возврат — прежние метки. Правка снимает их, следующий запуск ставит снова.

## Граница

Подписи вкладов вида `Test1.A1` остаются задачей 0008: сейчас список получает ту же карту, а видимая подпись строки не менялась. Спеки этого шага не обновлялись.
