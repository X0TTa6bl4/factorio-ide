# Проверка 0002

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

567 тестов, 0 падений, `duration_ms` 11285. В том числе два экземпляра `Arrivals` и `Departures` в порядке текста без `event` в схеме, одно имя `Gate` в двух разделах, повтор на заголовке, незакрытый блок, имя вне PascalCase, посторонний текст, строки, комментарии, шаблон, регулярное выражение и вложенный объект без сдвига строки ошибки.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/event-declarations.test.mjs
```

1 тест, 0 падений. Пустое поле, «Создать сценарий» вставляет `Block {` и выделяет имя, схема без `new EventCombinator`. `Arrivals` и `Departures` дают сигналы A=1 и B=3. Повтор `Arrivals` открывает диагностику, «К месту» выделяет второй заголовок. Перезагрузка возвращает тот же текст и порядок.

Тем же образом отдельно прогнаны `section-event-editor.test.mjs`, `event-workbench.test.mjs`, `event-integration-acceptance.test.mjs` и `editor-panels.test.mjs`: 13 тестов, 0 падений. Старый `export class` и проект с `event east` / `event west` по-прежнему открываются.
