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