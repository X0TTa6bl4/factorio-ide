# Проверка 0006

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

561 тест, 0 падений, `duration_ms` 11094. В том числе сценарий раздела без `event` и старый проект с двумя блоками: исходники, привязки, `state` и `run` сохраняются, текст схемы не меняется.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/section-event-editor.test.mjs \
  test/browser/event-workbench.test.mjs \
  test/browser/signal-contributors.test.mjs \
  test/browser/section-navigation.test.mjs \
  test/browser/two-stations.test.mjs \
  test/browser/trial-acceptance.test.mjs \
  test/browser/workbench-ui-acceptance.test.mjs \
  test/browser/editor-panels.test.mjs \
  test/browser/draft-persistence.test.mjs \
  test/browser/topbar-menu.test.mjs
```

Эти файлы прогнаны отдельными вызовами того же образа. Падений нет.

`section-event-editor.test.mjs`: создание класса не вставляет `new EventCombinator` в схему; шаг к тику 1 даёт `signal-B = 2`; отладка показывает `state.b = 2`; после перезагрузки схема и класс на месте; старый черновик с `east` и `west` открывает оба исходника, привязки `green_1` и `red_2`, а в схеме остаются `armed: 1` и `ready: true`.

Снимки: `create-1440.png`, `reload-1440.png`, `legacy-1440.png`.
