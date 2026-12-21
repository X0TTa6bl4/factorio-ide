# Скрипты агента (.cursor)

Утилиты для задач и оркестрации. **Не** часть браузерного приложения; только стандартная библиотека Python 3.

Запуск из корня репозитория:

```sh
python3 .cursor/scripts/task_queue.py list
python3 .cursor/scripts/task_status.py done --epic 0005 --task 0009
python3 .cursor/scripts/task_flags.py set priority high --epic 0006 --task 0001
```

## task_queue.py

`list` и `next` используют JSON-план. По умолчанию это `.cursor/skills/sequential-task-launch/plans/user-queue.json`. Для явного задания используй путь от корня проекта. Все команды этой утилиты работают на чтение.

```sh
python3 -B .cursor/scripts/task_queue.py next
python3 -B .cursor/scripts/task_queue.py list --json
task=.cursor/tasks/0001-task-_-demo/0000-demo.md
python3 -B .cursor/scripts/task_queue.py route --path "$task" --stage TESTS
python3 -B .cursor/scripts/task_queue.py prompt --path "$task" --stage TESTS
```

- Для `route` и `prompt` обязателен `--stage TESTS` или `--stage IMPLEMENTATION`. Для общего плана укажи корень задачи, для прежней отдельной приёмки — файл задания. `prompt` также поддерживает выбор по плану через `--epic` и `--task`. Он формирует только основу поручения.
- `route` возвращает JSON по истории выбранного этапа. `assign` указывает исполнителя, номер и путь будущей сводки. `verify_pass` требует сверить последнее одобрение. `escalate` останавливает очередь. При ошибке истории код выхода 2. Не запускай исполнителя по одному лишь выводу `prompt`.
- [Управляющий](../skills/sequential-task-launch/launch.md#выбор-исполнителя) проверяет зависимости и действительность PASS. `--reopen` учитывает утрату одобрения, сохраняя нумерацию. `--stalled` применим после двух подтверждённых возвратов без прогресса. В этом случае третья сводка содержит строку `Executor: grok`, по которой восстанавливается ранняя смена исполнителя.

Для [материалов этапа](../skills/task-workflow-ru/reference/naming.md#материалы-в-media) используй подкаталоги задачи. Ревьюер создаёт родительские папки для `report`. Скрипты читают и старые сводки из корня `media/`, и новые из `media/<номер>/<этап>/reviews/`. Одинаковые индексы в двух местах считаются конфликтом.

## test_manifest.py

[Скрипт](test_manifest.py) привязывает файлы проверок к конкретному ревью TESTS. Запускай из корня проекта системным Python 3. Git, коммит и запуск тестов для сверки не нужны.

```sh
# Подставь файл задания, номер текущего ревью и его входы.
task=.cursor/tasks/0001-task-_-demo/0100-example.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 --include test/unit/example --include test/fixtures/example.json
# После TESTS PASS повтори с теми же аргументами.
python3 -B .cursor/scripts/test_manifest.py save --task "$task" --review 1 --include test/unit/example --include test/fixtures/example.json
python3 -B .cursor/scripts/test_manifest.py check --task "$task"
```

- `--task` указывает на Markdown-файл корня, шага или fix-up. Первые четыре цифры его имени задают номер манифеста. `--review` — порядковый индекс TESTS. Для preview допустим только следующий номер после непрерывной истории сводок, начиная с 1. Технический повтор до появления сводки использует тот же номер. Ограничение попыток определяет route. Поддержка прежних индексов выше 10 не разрешает дополнительные ревью.
- Повторяй `--include` для файлов и каталогов. Каталоги проверяются рекурсивно, включая новые файлы. Одиночный путь удерживает только этот файл. Пропускаются каталоги `.git`, `__pycache__` и `node_modules`. Используй относительные пути без символических ссылок и переходов `..`. Указывай точные входы из `media/`, исключая сам манифест, отчёты и меняющиеся результаты прогонов.
- Для изолированного прогона добавь к `preview` и `save` параметр `--copy-root <путь-к-копии>`. Скрипт сверит в копии те же относительные пути с утверждаемыми файлами. В дальнейшем `check` использует сохранённый путь и сравнивает оба дерева с эталоном.
- `preview` выводит состав и общий SHA-256 будущего JSON без записи. Версия учитывает файл задания, индекс, область проверки и содержимое входов. В успешной сводке `media/0100/tests/reviews/grok-0100-tests-01.md` Grok вставляет отдельную строку `TESTS PASS SHA256=<64 строчных hex-символа из поля sha256>` без разметки.
- `save` заново вычисляет версию и сверяет её с последней сводкой TESTS этого файла. Только при совпадении атомарно записывает `media/0100/tests/manifest.json`, создавая папки при необходимости. Новое одобрение заменяет активный манифест в этой папке. Сводки сохраняются.
- `check` только читает. Если нового манифеста нет, использует прежний `media/0100-tests-manifest.json`. Поле `manifest` указывает фактический путь. Проверяет манифест по последней сводке и возвращает JSON с полями `changed`, `removed`, `added` и, при наличии копии, отдельным объектом `copy`. Переименование выглядит как удаление и добавление.

Код 0 означает успех указанной операции, 1 — расхождение файлов, 2 — ошибку аргументов, чтения или подтверждения версии. Только `check` с кодом 0 подтверждает соответствие сохранённой версии. [Порядок работы очереди](../skills/sequential-task-launch/review.md#манифест-проверок) определяет действия при расхождении.

Проверка очереди и манифеста на временных данных — `python3 -B -m unittest discover -s .cursor/scripts/tests -v`.

## task_status.py

Скрипт меняет `status` и `updated`. Для шага или fix-up укажи путь к файлу с `parent` на единственный корень задачи. При начале или возобновлении используй `--with-parent`. Для `blocked` добавляй его только при блокировке всей задачи. Завершай шаг и задачу отдельно.

```sh
python3 .cursor/scripts/task_status.py in-progress --epic 0005 --task 0009
python3 .cursor/scripts/task_status.py in-progress --path "$step" --with-parent
python3 .cursor/scripts/task_status.py done --path "$step"
python3 .cursor/scripts/task_status.py done --path .cursor/tasks/_archive/0008-task-_-mobile-control-layout/
python3 .cursor/scripts/task_status.py planned --epic 0006 --all-in-epic --dry-run
```

## task_flags.py

Любые ключи frontmatter:

```sh
python3 .cursor/scripts/task_flags.py show --epic 0005 --task 0001
python3 .cursor/scripts/task_flags.py get status --epic 0005 --task 0001
python3 .cursor/scripts/task_flags.py set priority high --epic 0006 --task 0002
python3 .cursor/scripts/task_flags.py unset parent --path path/to/0000-foo.md
```

Целевой объект задаётся так же: `--epic` + `--task`, верхний уровень `--task` без epic, `--path` к каталогу или `0000-*.md`, `--all-in-epic` с `--epic`.

## lib/tasks.py

Общая библиотека: корень репо, разбор frontmatter, поиск задач. Импортируется другими скриптами в этой папке.
