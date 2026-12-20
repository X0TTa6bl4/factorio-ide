# Скрипты агента (.cursor)

Утилиты для задач и оркестрации. **Не** часть браузерного приложения; только стандартная библиотека Python 3.

Запуск из корня репозитория:

```sh
python3 .cursor/scripts/task_queue.py list
python3 .cursor/scripts/task_status.py done --epic 0005 --task 0009
python3 .cursor/scripts/task_flags.py set priority high --epic 0006 --task 0001
```

## task_queue.py

`list` | `next` | `prompt` по JSON-плану. План по умолчанию:
`.cursor/skills/sequential-task-launch/plans/user-queue.json`

```sh
python3 .cursor/scripts/task_queue.py next
python3 .cursor/scripts/task_queue.py prompt --task 0009 --epic 0005
python3 .cursor/scripts/task_queue.py list --json
```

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

- `--task` указывает на Markdown-файл корня, шага или fix-up. Первые четыре цифры его имени задают номер манифеста. `--review` — индекс TESTS от 1 до 10.
- Повторяй `--include` для файлов и каталогов. Каталоги проверяются рекурсивно, включая новые файлы. Одиночный путь удерживает только этот файл. Пропускаются каталоги `.git`, `__pycache__` и `node_modules`. Используй относительные пути без символических ссылок и переходов `..`. Указывай точные входы из `media/`, исключая сам манифест, отчёты и меняющиеся результаты прогонов.
- Для изолированного прогона добавь к `preview` и `save` параметр `--copy-root <путь-к-копии>`. Скрипт сверит в копии те же относительные пути с утверждаемыми файлами. В дальнейшем `check` использует сохранённый путь и сравнивает оба дерева с эталоном.
- `preview` выводит состав и общий SHA-256 будущего JSON без записи. Версия учитывает файл задания, индекс, область проверки и содержимое входов. В успешной сводке `media/grok-0100-tests-01.md` Grok вставляет отдельную строку `TESTS PASS SHA256=<64 строчных hex-символа из поля sha256>` без разметки.
- `save` заново вычисляет версию и сверяет её с последней сводкой TESTS этого файла. Только при совпадении атомарно записывает `media/0100-tests-manifest.json`. Новое одобрение заменяет активный манифест. Сводки сохраняются.
- `check` только читает. Проверяет манифест по последней сводке и возвращает JSON с полями `changed`, `removed`, `added` и, при наличии копии, отдельным объектом `copy`. Переименование выглядит как удаление и добавление.

Код 0 означает успех указанной операции, 1 — расхождение файлов, 2 — ошибку аргументов, чтения или подтверждения версии. Только `check` с кодом 0 подтверждает соответствие сохранённой версии. [Порядок работы очереди](../skills/sequential-task-launch/review.md#манифест-проверок) определяет действия при расхождении.

Проверка самой утилиты на временных данных — `python3 -B .cursor/scripts/tests/test_manifest.py -v`.

## task_status.py

Только поле `status` (с обновлением `updated`):

```sh
python3 .cursor/scripts/task_status.py in-progress --epic 0005 --task 0009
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
