# Проверка 0006

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

590 тестов, 0 падений, `duration_ms` 18312. В теле `Arrivals` подсказки — `public`, `before` и `after`. Внутри `before()` есть `this.tick`, `this.send`, `this.messages.getNew`, `this.messages.getLast` и `this.messages.getAll`; `init`, `main`, `peers` и `receiver` туда не входят. `this.state.` показывает внутреннее `lastTrain` и публичное `arrived`. `South.Inbox.` отдаёт только публичное поле. Класс `extends EventCombinator` по-прежнему предлагает `init`, `main`, `EventCombinator` и `this.pulse`.

## Браузер

Тот же `docker run` с `--ipc=host` и `node --test --test-reporter=spec`.

Первый набор: `event-declarations`, `event-workbench`, `section-event-editor`, `event-messages` и `events-editor-ui` — эти тесты прошли. `event-integration-acceptance` тогда ждал меню `Network.` после закрывающей скобки блока и не открыл его.

После правки `Network.` вне блока:

- `event-integration-acceptance`, `events-editor-ui` и модульные подсказки объявления: 7 тестов, 0 падений, `duration_ms` 4660.
- `workbench-ui-acceptance`: 2 теста, 0 падений, `duration_ms` 15573.

На 1440 px во вкладке нет кнопки «Отладка», диалога и вкладок «Состояние» / «Сообщения». «Создать сценарий» выделяет имя `Block`. Повтор имени пишет в список «блок Arrivals» и «строка»; Enter на замечании выделяет второе имя. Enter в поле вставляет перевод строки. `this.` внутри `before()` показывает `this.tick`, `this.send`, `this.messages.getNew` и `this.messages.getLast`. На 390 px поле, подсказка `public` и строка диагностики доступны, документ не шире окна. `Network.` после блока по-прежнему предлагает создать сеть.

## Граница

Прямая страница `pages/event/` сохраняет своё состояние и таблицу сообщений. Руководство и спецификация редактора всё ещё описывают кнопку «Отладка»; их обновление остаётся в 0010.
