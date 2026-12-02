# Проверка 0006

Дата: 2026-12-02. Ветка `codex/project-sections`. Образ `f-logic-dev:1.56.1`.

## Модульная проверка

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/project/signal-contributors.test.mjs \
  test/unit/project/section-compile.test.mjs
```

14 тестов, 0 падений. Разбор `green_1` / `signal-A` на тике 1: `ready_north · Constant` / `green_output` / +2 и `dispatch · Arithmetic` / `green_output` / +5, сумма 7. Лампа `watch` и `red_output` в этот разбор не входят. На тике 2 вклад `dispatch` равен −1, итог 1. Шаг назад и новый запуск после сброса возвращают тик 1, итог 7 и вклады +2, +5. Два `Constant` на `signal-B` различимы по имени и id. У `router` в разборе `green_1` указан выход `north_out`, а `south_out` остаётся на `green_4`. Одноимённые локальные `green_1` не смешиваются. Удерживаемые 2 и импульс 3 дают 5, на следующем тике остаётся 2. `2147483647 + 1` публикуется как `-2147483648`.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/signal-contributors.test.mjs
```

1 тест, 0 падений. На 1440 px кнопка значения открывает «Источники сигнала»: сеть `green_1`, сигнал `signal-A`, тик 1, итог 7, колонки в одну строку. Запись `ready_north` открывает код Северной и выделяет `green_output`. Escape возвращает фокус к значению. Тик 2 показывает итог 1 и вклад `-1`. Шаг назад и сброс с новым шагом снова дают итог 7 и `+2`, `+5`. `signal-B` показывает два разных `Constant`. Запись `north_out` открывает выход событийного блока. На 390 px у записи две строки: путь и имя сверху, порт и вклад снизу.
