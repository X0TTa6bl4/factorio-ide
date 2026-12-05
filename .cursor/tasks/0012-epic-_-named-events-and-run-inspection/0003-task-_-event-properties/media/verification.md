# Проверка 0003

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

571 тест, 0 падений, `duration_ms` 11091. В том числе начальные `lastTrain` и `public arrivedTrains`, отдельные массивы двух экземпляров, `self` и адрес другого раздела, закрытое поле, отказ записи и мутации снимка, один снимок для `before` и `after`, сброс к начальным значениям и восстановление снимка через Worker.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/case-completion.test.mjs \
  test/browser/section-networks.test.mjs \
  test/browser/event-declarations.test.mjs
```

6 тестов, 0 падений, `duration_ms` 5421. Редактор событий по-прежнему принимает API, создаёт два блока и сеть. Подсказки разделов, блоков и публичных полей проверены модульным тестом каталога; отдельный щелчок по `self.` в браузере не делался.
