# Проверка 0010

Образ `f-logic-dev:1.56.1`. Команды из корня репозитория.

Контрольный проект: папка «Линия», раздел Test1 и вложенная папка «Узел» с глобальным разделом Test2. Блоки Feed, Watch и Inbox. Локальная отправка `self.Watch` и межраздельная `Test2.Inbox`. В схеме арифметический и сравнивающий, плюс постоянный источник для условия сравнивающего.

## Unit

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node dev/commands.mjs test
```

593 теста, 0 падений, `duration_ms` 11522. Адрес `Test2.Inbox` находится, `Узел.Inbox` и `Линия.Feed` — нет. Индексы: `Test1.A1`, `Test1.A2`, `Test2.C1`, `Test2.D2`. Общий `green_1` один. Порядок фаз при Test1 первым — Feed, Watch, Inbox; при Test2 первым — Inbox, Feed, Watch. Сигналы и ящик от перестановки не меняются. Планировщики `full` и `optimized` совпали.

Сообщение тика 4 читается на тике 5: `getNew()` и `getAll()` видят `local` и `cross`, повтор возвращает те же объекты. На тике 6 `getNew()` равен null, `getLast()` хранит тип. Внутреннее поле даёт `closed-field`. На тике 5 чужой `stamp` ещё 4, своё `opened` уже 5, а `self.Watch.opened` остаётся 0. На тике 6 снимок показывает 5.

На тике 10 фазы выполнились при неизменном входе, каналов C, D и E нет, чтение D даёт 0. На тике 11: C = 1 от `Test1.Feed`, D = 2 от `Test1.A2`, E = 7 от `Test1.Feed`. С тика 1 signal-A имеет итог 0 при вкладах `Test1.A1` +1 и `Test2.D2` −1. След локального сообщения, signal-F = 1, появляется на тике 6.

## Браузер

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  test/browser/event-run-acceptance.test.mjs
```

1 тест, 0 падений, `duration_ms` 3418. До запуска меток нет и в тексте нет `A1`. На тике 1 у Test1 видны `A1` и `A2`, строка signal-A равна 0 и раскрывает `Test1.A1` +1 и `Test2.D2` −1. У Test2 метки `C1` и `D2`. На тике 5 signal-F ещё нет, на тике 6 он равен 1. На тике 10 каналов C, D и E нет, на тике 11 они равны 1, 2 и 7. Шапка событий не содержит «Отладка». Пауза держит номер тика и метки. Сброс возвращает 0, метки остаются. Повторный запуск снова двигает тик.

Снимки: `acceptance-1440.png`, `acceptance-390.png`. На 390 px вклады signal-A остаются в одной строке, документ не шире окна.

Статьи руководства на широком и узком окне:

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  --tmpfs /tmp:rw,exec,mode=1777 -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --test --test-reporter=spec \
  --test-name-pattern "все статьи открываются" \
  test/browser/docs-page.test.mjs
```

1 тест, 0 падений, `duration_ms` 1697.

## Граница

Запись `before()` не видна комбинаторам той же границы: она, как и запись `after()`, входит во вход следующего шага. На границе 10 каналов ещё нет, на границе 11 видны запись, выход комбинатора и отложенная запись `after()`. Спеки и руководство приведены к этому правилу и отделяют его от задержки игрового комбинатора. Прямая страница `pages/event/` по-прежнему принимает один `export class`. Старая декларация `event` сохраняется.
