# Проверка 0004

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

577 тестов, 0 падений, `duration_ms` 13857. Порядок фаз следует дереву и тексту, активный раздел его не меняет. `this.tick === 10` срабатывает при постоянном входе и выключенных `every_tick` / `input_changed`. Запись `A = 1` из `before` на тике 10 даёт `B = 2` у `A * 2` на тике 11. `after` видит этот расчёт и своё состояние после `before`; чужое публичное поле остаётся снимком начала тика. Сбой `after` не публикует тик. Повтор после восстановления и перестановка независимых блоков дают те же сигналы. Планировщики `full` и `optimized` совпали.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/event-declarations.test.mjs \
  test/browser/section-event-editor.test.mjs \
  test/browser/event-integration-acceptance.test.mjs
```

4 теста, 0 падений, `duration_ms` 6316. На тике 10 сигналов ещё нет, на тике 11 видны `signal-A = 1`, `signal-B = 2` и `signal-C = 7`, в состоянии `b = 2`. Записи двух блоков появляются на следующем шаге.

## Граница

Блок без `before` и `after` по-прежнему вызывает `main`. В фазовом шаге `main` не вызывается. Меню режима запуска у старой декларации `event` не снималось: это отдельный стенд и задача редактора 0006. Спеки шага обновляются в 0010.
