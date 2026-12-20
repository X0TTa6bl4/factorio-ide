# Проверка 0008

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/unit/project/signal-contributors.test.mjs \
  test/unit/project/combinator-index.test.mjs \
  test/unit/project/section-compile.test.mjs
```

29 тестов, 0 падений, `duration_ms` 297. В общей сети `green_1` на тике 1 итог `signal-A` равен 0, источники `Test1.A1` +1 и `Test2.D2` −1; путь папки остаётся в `path`, в подпись не входит. До шага и после снятия вклада строки нет. Обычное и редкое `iron-plate` не смешиваются, редкое качество даёт итог 0 и две строки. Локальные `green_1` разделов Alpha и Beta держат разные id. Снимок тика 2 сохраняет `Hold.Pulse` +5 и +8 на `green_1` и `green_2`; на тике 3 вклад `green_1` снят, `green_2` и выходы `Hold.A3` остаются. Шаг назад возвращает тик 2. `retire` обнуляет живую публикацию и карту индексов. Прежние суммы +2/+5, импульс и int32 на месте; подписи комбинаторов стали `North.C1` и `South.A1`.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/signal-contributors.test.mjs
```

2 теста, 0 падений, `duration_ms` 3551. Диалог источников на тике 1 показывает `North.C1` +2 и `South.A1` +5, на тике 2 вклад арифметики −1. Переход к выходу, шаг назад, сброс и узкая ширина сохраняют прежнее поведение. Раскрытие строки на месте остаётся задачей 0009.

## Граница

Спеки этого шага не обновлялись.
