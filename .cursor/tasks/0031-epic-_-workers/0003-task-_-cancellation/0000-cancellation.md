---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, timing, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-workers.md
predecessor: ../0002-task-_-lifecycle/0000-lifecycle.md
created: 2026-12-26
updated: 2026-12-26
---

# 0031/0003. Прервать заменённый расчёт внутри Worker

## Контракт

После [0002](../0002-task-_-lifecycle/0000-lifecycle.md) на принятой версии. [WRK-007](../../../docs/v2/modules/workers/protocol.md#wrk-007), [ARCH-004](../../../docs/v2/architecture/principles.md#arch-004) и [P05](../../../docs/v2/testing/performance.md#tst-005). На уже подключённом канале пометить заменяемые чтения у владельца операции. Полоса задаётся видом работы и документом либо представлением. Отправитель удерживает один активный запрос и последнее ожидание. Новый ввод повышает generation, снимает прежнее ожидание без postMessage и сигнализирует активному. Снятый запрос завершить cancelled. Уже отправленный устаревший результат не вызывать в apply. `cancel(lane,generation)` относится только к указанному поколению. Подтверждение отправки сигнала не доказывает завершение работы.

- В режиме atomic на каждую одновременно активную полосу выделяется своя Int32-ячейка из общей памяти, переданной при connect. Отправитель выставляет сигнал через Atomics и снимает его между фактическим завершением старого и началом следующего запроса. Никакой общей памяти на гостевом канале Event.
- В cooperative между порциями дать управление очереди задач, чтобы получатель обработал Cancel исходного Header. На активный запрос передавать максимум одну отмену. Цепочка одних микрозадач не обеспечивает приёма сообщения.
- Обработчик чтения получает от транспорта локальные функции проверки отмены и уступки управления. Вычислитель вызывает их внутри прохода и перед заменой своего кеша. Транспорт отдельно проверяет актуальность перед отправкой и применением. Хранить прикладной кеш в Workers запрещено. Правки, шаги, почта, внешние эффекты и их подтверждения не подчиняются замене. До появления Analyzer измерить работу на синтетическом проходе обработчика, затем повторить у владельца.

## Критерии приёмки

- [ ] C1. Отбрасывание ещё не начатой работы, замена без очереди и независимость полос. WC-01, 05–07 в 0200.
- [ ] C2. Доказанное прерывание внутри вычисления и сохранение результата. WC-02–04, 08–09 в 0200.
- [ ] C3. Отдельно измеренное время реакции и проверка состава серий. WM-01 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Остановить вычисление и ограничить очередь](./0200-cancellation.md)
- [ ] [0300. Измерить реакцию занятого исполнителя](./0300-measurement.md)

## Проверка

Подготовить и запустить [все кейсы](./0100-tests.md#тест-кейсы) до изменения продукта. Принимать корень по [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить наблюдения каждого варианта с фактическим завершением. Доказательства корня в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
