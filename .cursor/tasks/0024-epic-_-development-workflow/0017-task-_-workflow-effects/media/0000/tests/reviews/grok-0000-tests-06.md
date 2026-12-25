Verdict: CHANGES_REQUIRED
Executor: grok

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0017-task-_-workflow-effects/0000-workflow-effects.md`
Этап: TESTS · запуск 1 · попытка 6/6 · сквозной индекс 6 · исполнитель grok
Объём: полное ревью после перевода всех вариантов W17-02 на close M и пакет до architecture, смены digest и цепочки интервалов журнала. Предыдущая сводка: [grok-0000-tests-05.md](./grok-0000-tests-05.md)
Версия: самостоятельно пересчитан preview из 39 путей; SHA256 `2668ff3fb1a3cd37e6f05dab1cab8e4ef6b7eac167ba7410ab7e78b00faa25d3` совпал. Корень `0000` и продукт не входят.
Доказательства: [unittest-w17.log](../runs/0100/6-w17/unittest-w17.log) 144.805 с, 31 FAIL; [unittest-w04.log](../runs/0100/6-w17/unittest-w04.log) OK; [unittest-w11.log](../runs/0100/6-w17/unittest-w11.log) FAIL только `W11-03-cli`; [run-summary.json](../runs/0100/6-w17/run-summary.json); [contract-coverage.md](../contract-coverage.md)
Закрыты на этой версии: T17-B4 (интервалы дописаны с `seq`/`prevSeq`/`digest`; проверка цепочки и повтор того же `requestId` доходят до CLI stats; RED — `events_path`). Сохранить T17-B1 (JSON журнала close, `post-commit` только во временном Git), T17-B2 (`missing-tests` через публичный `return`), T17-B5 (architecture-контроль падает на RED), T17-B6 (нет seed/`save_state`), T17-B7 (`W11-03-cli` читает журнал), T17-B8 (preview без корня и продукта). A теперь `mod-A`, revision CLI берётся из `contractDigest` / `implementationRevision` / `packageRevision`.

## T17-B3. После close M отсутствие architecture не наблюдается: все варианты W17-02 останавливаются на close_ready

- Место: [test_w17.py](../../../../../../../../scripts/tests/test_w17.py) `W17-02-a/b/c/x`; [w17_support.py](../../../../../../../../scripts/tests/w17_support.py) `prepare_architecture_module_stand`, `prepare_closed_module_and_package`, `require_package_after_closed_m`; [workflow.py](../../../../../../../../scripts/workflow.py) `KNOWN_OPS`; лог `W17-02-*`; сводка 05 T17-B3
- Критерий: после последней закрытой задачи M — пакет и `ARCHITECTURE_REQUIRED`; A закрыта до senior APPROVED на текущую версию; отсутствие операции `architecture` и шлюза обнаруживается на TESTS. GREEN достижим на целевом контракте.
- Факт: лог попытки 6 для всех `W17-02-a/b/c/x` и sensitivity — `close_ready` без коммита и `done`. `next` после закрытого M, формирование пакета и CLI `architecture` не вызываются. `unknown_command` в официальном логе нет. A создана как `mod-A`, B как `other-N`. Положительный путь `b` после пакета вызывает architecture, затем `next` и требует выдачу A; порт W10 после пакета сначала возвращает `ARCHITECTURE_REQUIRED`, независимую B допускает отдельно, A открывает после APPROVED.
- Причина: предусловие close M скрыло дефект architecture за незакрытым close. На текущем продукте отсутствие шлюза после закрытого M не показано. RED всех вариантов W17-02 совпадает с фактором W17-01.
- Рекомендация: сохранить close M и пакет до положительного допуска и раздельные стенды `a/b/c`. На TESTS отдельно показать отсутствие architecture либо отсутствие пакета/`ARCHITECTURE_REQUIRED` после закрытого M. Сохранить RED `close_ready` у close, запрет runtime без журнала и digest версии architecture. После пакета не требовать выдачу A, пока слот занят независимой B, либо явно завершить B до открытия A.
- Совместная проверка: `W17-02-a/b/c/x` с W10 на CLI `next` после закрытого M и P(17) вместе с W17-01 close.
