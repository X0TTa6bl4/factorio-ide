# Проверка 0005

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

586 тестов, 0 падений, `duration_ms` 12082. Отправка на тике 4 читается адресатом на тике 5: обе фазы видят один набор, повторный `getNew()` возвращает тот же объект. На тике 6 `getNew()` равен null, `getLast()` хранит последнее. Пустой ящик до первой доставки даёт null из обоих методов. `getAll()` отдаёт все новые сообщения тика в порядке id отправителя и sequence. Тело сообщения копируется при отправке. Восстановление границы и reset возвращают ящик. Подсказки содержат `this.messages.getNew`, `this.messages.getLast`, `this.messages.getAll` и `this.send` и не содержат `this.peers`.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/event-messages.test.mjs
```

1 тест, 0 падений, `duration_ms` 2780. На тике 5 сигналов доставки ещё нет. На тике 6 видны `signal-A = 3`, `signal-D = 1` и `signal-E = 1`: свой блок и два отправителя другого раздела, обе фазы и повторное чтение. На тике 7 появляется `signal-B = 1` — новой доставки нет, `getLast()` сохранил сообщение. Шаг назад убирает `signal-B` и оставляет доставку тика 6; повторный шаг возвращает `signal-B`.

## Граница

`this.peers` убран из API блока и подсказок. Старое объявление `peers { receiver }` в тексте комбинаторов и `circuit.setPeers` остаются для прежнего формата. Интеграционные спецификации по-прежнему обновляются в 0010.
