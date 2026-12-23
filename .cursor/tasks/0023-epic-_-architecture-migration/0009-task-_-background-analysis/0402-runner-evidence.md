---
type: fix-up
status: done
priority: high
created: 2026-12-22
updated: 2026-12-23
parent: ./0000-background-analysis.md
predecessor: ./0401-editor-verification.md
---

# 0402. Достоверность выборки и полного набора

[Контракт](./0000-background-analysis.md) · [Предшественник](./0401-editor-verification.md)

Самостоятельная приёмка до 0403. Исправляет RUN-01/02/05 [раннера 0002](../0002-task-_-test-contours/0000-test-contours.md). История 0401 сохраняется. На TESTS запускай каждый файл из обязательного GREEN отдельно через ./dev/f-logic --timeout 600 test:select --file <путь>. До объединённого запуска проверь по текущему реестру, что все три пути обнаруживаются. Пока выборка ненадёжна, отдельно подтверди каждое имя по выводу и исходному файлу. Отсутствие события блокирует подтверждение. Изолированные положительные и заведомо падающие примеры запускай только внутри тестов CLI.

## TESTS и критерии

- [x] `RUN-F1 — смешанная выборка не теряет файл` в integration/runner-cli. Зарегистрированный файл вместе с неизвестным либо существующим незарегистрированным → ошибка с путём до частичного запуска, также с --list. Два известных → оба ровно раз. Повтор того же пути не удваивает запуск. → **GREEN** на текущем прогоне, [журнал](media/0402/tests/three-file-regression.log).
- [x] `RUN-F2 — файл и фактическое имя` там же. Из двух имён одно отсутствует → реальный запуск завершается ошибкой с именем. Нулевой набор, одноимённый случай чужого файла и skip не доказывают требуемый случай. Для пар с совпадающими именами запускай файлы отдельно. --list показывает файлы без исполнения, не подтверждает имена. При сочетании --name и --list выдай явную диагностику об ограничении в stderr, сохрани формат списка в stdout. Сохрани отдельный --list без имён. → **GREEN** на текущем прогоне, [журнал](media/0402/tests/three-file-regression.log).
- [x] `RUN-F3 — карта известного изменения` в unit/runner-selection. Для pages/configure/page.js задай реальную связь с производителем, контрактами и редактором по репозиторию. Сверь точное множество с независимым списком путей, включая integration/analysis-ready и integration/analysis-worker, исключи несвязанную проверку CLI. Отдельный неизвестный путь и смесь с ним дают объяснённый полный детерминированный набор. → **GREEN** на текущем прогоне, [журнал](media/0402/tests/three-file-regression.log).
- [x] `RUN-F4 — полный набор без фикстур` в integration/runner-acceptance. Сверь команды планирования test и test:full с независимым обходом тестовых корней и явным перечнем исключений. Для быстрого test проверь Unit, Module, ViewModel, чистые Contract и прочие быстрые Node-наборы без запуска браузера по RUN-01. Для test:full включи все детерминированные уровни, Performance smoke, структурные проверки и c8. Вне unit/browser на аудите найден 21 файл, число меняется. Исключи служебные test/fixtures, намеренные падения и отдельные измерительные серии. Потеря уровня, дубль, неверный профиль, добавленная фикстура и отсутствующее событие каждого по отдельности ломают сверку. Проверь исполнение на малом наборе через тот же путь без рекурсивного test:full. → **GREEN** отдельным процессом CLI: отказ при recursive skip, при `tests 0` и при отсутствии pass каждого из двух файлов. Дочерний журнал: `tests 13`, `pass 13`. [runner-acceptance.log](media/0402/tests/runner-acceptance.log).

## IMPLEMENTATION

Граница — dev/runner-selection.mjs, runner-cli.mjs, runner-test-registry.mjs, runner-acceptance.mjs и commands.mjs в dev/. Сохрани фильтры, профили браузера, последовательность, коды ошибок и охрану покрытия. Планировщик полного запуска и его фактическая команда должны использовать один состав. Для каждого завершённого случая выведи путь, имя, режим и исход. Сверь файлы и случаи с независимым ожиданием. При отсутствии реальных имён в журнале добавь их в раннер. На TESTS зафиксируй ожидаемый состав и тесты, исключи исправляемый код раннера из манифеста. Проверку настоящего полного журнала проводит 0010/0400. Здесь полный прогон запрещён.

## Допуск к реализации

- [x] Для RUN-F1–F4 и регрессии предъявлены тест, утверждение, исход и контроль. Манифест review 5 сохранён; `test_manifest.py check` — ok. Код `dev/` вне манифеста.
- [x] TESTS PASS — [grok-0402-tests-05.md](./media/0402/tests/reviews/grok-0402-tests-05.md), SHA256=`d72ae3ddb1c40884b8215135c73ac12f2251ec8e5f1936d1bd4a55397f7b1e0c`.

## Обязательный GREEN

Все случаи перечисленных файлов, включая прежние проверки. Используй точные имена из матрицы вместе с ID. Сверь фактическое исполнение по [протоколу эпика](../0000-architecture-migration.md#доказательство-запуска).

```sh
./dev/f-logic --timeout 600 test:select --file test/unit/runner-selection.test.mjs \
  --file test/integration/runner-cli.test.mjs \
  --file test/integration/runner-acceptance.test.mjs
```

- [x] Приложены версия, фактический исход по каждому ID, контроль отказа и ссылка на журнал. [evidence](media/0402/tests/evidence.md) · [id-results](media/0402/tests/id-results.json)
- [x] RUN-F1–F4 и регрессия RUN-01.01–03, RUN-02.01–03, RUN-03.01–02, RUN-05.01–02 — **GREEN** на IMPLEMENTATION (14/14, код 0). Дочерний журнал RUN-F4: tests 13, pass 13, без recursive skip. [id-results](media/0402/implementation/id-results.json) · [iter3-combined-green.log](media/0402/implementation/iter3-combined-green.log)
- [x] IMPLEMENTATION PASS — [grok-0402-implementation-03.md](./media/0402/implementation/reviews/grok-0402-implementation-03.md), manifest review 5, check ok, SHA256=`d72ae3ddb1c40884b8215135c73ac12f2251ec8e5f1936d1bd4a55397f7b1e0c`. Правки раннера — iter 1–2 (`dev/runner-cli.mjs`, `dev/runner-test-registry.mjs`, `dev/commands.mjs`); на принимаемой iter 3 `dev/` не менялся.

## Результаты

- TESTS ит.5 (возврат RUN-F4-EXEC) — [evidence.md](./media/0402/tests/evidence.md), [id-results.json](./media/0402/tests/id-results.json). Малый набор RUN-F4 через отдельный процесс CLI. Журналы: [runner-acceptance.log](./media/0402/tests/runner-acceptance.log), [three-file-regression.log](./media/0402/tests/three-file-regression.log), [run-f4-child.log](./media/0402/tests/run-f4-child.log). Манифест [manifest.json](./media/0402/tests/manifest.json), review 5, count=21.
- IMPLEMENTATION ит.3 — FILTER-AREA закрыт; состав `test`/`test:full` сходится с обходом; обязательный GREEN 14/14.
- Приёмка 0402 подтверждена управляющим после двух PASS. TESTS: [grok-0402-tests-05.md](./media/0402/tests/reviews/grok-0402-tests-05.md), SHA256=`d72ae3ddb1c40884b8215135c73ac12f2251ec8e5f1936d1bd4a55397f7b1e0c`. IMPLEMENTATION: [grok-0402-implementation-03.md](./media/0402/implementation/reviews/grok-0402-implementation-03.md). Корень 0009 остаётся в работе; следующий fix-up — [0403](./0403-runner-readiness.md).
