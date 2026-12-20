# Проверка 0007

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория. Дата прогона: 2026-12-04.

## Unit

```sh
./dev/f-logic test
```

561 тест, 0 падений, `duration_ms` 10807. В том числе фазы `before` / `after` на шаге 9→10→11 и примеры руководства.

Отдельно тем же образом:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/unit/docs/guide-samples.test.mjs \
  test/unit/docs/event-entities.test.mjs
```

5 тестов, 0 падений, `duration_ms` 357.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/event-integration-acceptance.test.mjs
```

2 теста, 0 падений, `duration_ms` 4551.

В редакторе событий «Создать сеть» добавляет `green_1`. На границе 10: `signal-A = 1`, `signal-B = 2`, `signal-C` нет, отладка показывает `state.b = 2`. На границе 11: `signal-C = 7`, A и B остаются. После перезагрузки повтор шагов даёт те же значения. Старый черновик открывает `east` и `west`, привязки `green_1` и `red_2`, в схеме остаются `armed: 1` и `ready: true`.

До прогона таблица сетей пустая, без «Нет прогона». Снимки: `idle-1440.png`, `idle-390.png`, `tick11-1440.png`, `tick11-390.png`, `legacy-1440.png`.
