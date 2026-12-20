# Проверка 0001

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

562 теста, 0 падений, `duration_ms` 12545. В том числе `NorthStation` и `Test1`, отказ повтора в другой папке и формата вне PascalCase, адрес `NorthStation.Arrivals` после переноса и смены активного раздела, сообщение импорта с именем раздела.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/section-names.test.mjs \
  test/browser/section-navigation.test.mjs \
  test/browser/starter-clock.test.mjs \
  test/browser/global-section-ui.test.mjs \
  test/browser/editor-panels.test.mjs \
  test/browser/draft-persistence.test.mjs \
  test/browser/section-event-editor.test.mjs \
  test/browser/signal-contributors.test.mjs \
  test/browser/event-integration-acceptance.test.mjs \
  test/browser/trial-acceptance.test.mjs \
  test/browser/workbench-ui-acceptance.test.mjs
```

Эти файлы прогнаны тем же образом. Падений нет.

`section-names.test.mjs`: стартовый раздел `Main`; создание `NorthStation` с подсказкой формата; `north station` оставляет текст, фокус и причину формата; то же имя в папке «Соседняя папка» показывает конфликт; перенос `South` в корень и обратно не меняет имя; смена активного раздела оставляет `South`. Папки по-прежнему принимают свободные имена.
