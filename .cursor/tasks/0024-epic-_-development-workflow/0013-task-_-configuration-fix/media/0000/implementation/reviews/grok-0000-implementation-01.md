Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0013-task-_-configuration-fix/0000-configuration-fix.md`
Этап: IMPLEMENTATION
Запуск: 1
Попытка: 1/6
Сквозной индекс: 1
Версия TESTS: `76a6ba126681c5f1bb8f16ec33069640eefbd96a8880fb00d41b0605e53a1792` (review 6; `check` status ok, 30 файлов без изменений)
Объём: полное ревью A1–A6 / AC-01..03 / W13-01..03 и W01-01..03; код `workflow.py` и `workflow_v2/*`; доказательства 0200 и 0300
Предыдущая сводка IMPLEMENTATION: нет
TESTS: [grok-0000-tests-06.md](../../tests/reviews/grok-0000-tests-06.md)

Доказательства GREEN: [0300-green.json](../0300-green.json), [p01-green.json](../p01-green.json), [p13-green.json](../p13-green.json), [logs/p01-0300-attempt1.log](../logs/p01-0300-attempt1.log) OK 6/6, [logs/p13-0300-attempt1.log](../logs/p13-0300-attempt1.log) OK, 166 subTest совпали с [contract-coverage.md](../../tests/contract-coverage.md). 0200 отдельно: [p01-green-0200-attempt1.json](../p01-green-0200-attempt1.json), [p13-green-0200-attempt1.json](../p13-green-0200-attempt1.json). Манифест 0001 не менялся. Тесты ревьюером не запускались.

По коду и GREEN закрыты относительно исходных A1–A6: политика/limits/containers/timeouts отвергаются; конверт из семи полей на штатном `--request`; DENIED до чтения файла; config не пишет launch/snapshotPath/счётчик; фабрика `create_context_from_snapshot` даёт независимую копию; пути без symlink/`..`/абсолютных; вне Git ERROR/5; DENIED без снимка; P(01) и P(13) разведены. Этого недостаточно для PASS: ниже открытый аналог A2 на ошибках argparse.

## I1. argparse-ошибки CLI не дают JSON-конверт

- Место: [workflow.py](../../../../../../../scripts/workflow.py) `main`, `parser.parse_args`; внешнего перехвата `SystemExit` от argparse нет
- Критерий: контракт 10.3 — один JSON в stdout, семь полей; «Единственный JSON в stdout также при ошибке аргументов, чтения и разбора»; [W13-02](../../../../tests/W13-02.md) — во всех ветвях ровно один JSON; A2
- Факт: `python3 -B .cursor/scripts/workflow.py config --unknown-flag` печатает usage в stderr и `error: unrecognized arguments: --unknown-flag`, stdout пустой, код 2. То же для `--request` без значения и для лишнего позиционного `extra`. Пропуск `--request` уже даёт JSON INVALID/`request_parse` — соседняя ветка исправлена, argparse-отказы нет
- Причина: разбор argv отдан стандартному `ArgumentParser.error`, который завершает процесс до `emit_response`
- Исправление: на любой отказ разбора argv вернуть тот же контрактный конверт INVALID/2 (или согласованный ERROR, если так решит контракт) с семью полями, без traceback и без текста usage в stdout. Сохранить уже рабочие JSON-ветки: неизвестная OP, пропуск `--request`, битый JSON, DENIED, ERROR/5 вне Git
- Проверка: три воспроизведения выше плюс W13-02-a-no-request и неизвестная OP; P(01) и P(13) на той же версии после правки. Принятые тесты можно не менять, если CLI сам закрывает эти аналоги
