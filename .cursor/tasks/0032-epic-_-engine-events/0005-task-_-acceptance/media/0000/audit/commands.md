# Приёмка 0032/0005

Копия `/private/tmp/f-logic-0032-45d23c80`. Версии входов и допуски до обработки в [versions.json](versions.json). Запуски выполняет оркестратор последовательно в общем слоте. Имена файлов журналов и коды выхода сверять с [материалами прогонов](../implementation/).

## Штатные команды из постановки

```sh
./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 1800 test:full
```

Отдельные измерения не включены в счётчики штатной серии. Запуски на том же образе, с пустым списком дополнительных init-скриптов. Переменная `AUDIT_RUN` разделяет каталоги записи. Использованное имя нельзя повторять при наличии файлов. Ниже приведены эквивалентные команды без оформления журналов.

```sh
A=./.cursor/tasks/0032-epic-_-engine-events/0005-task-_-acceptance/media/0000/audit
docker run --rm --init --user 501:20 -e HOME=/tmp -e AUDIT_RUN=guard01 -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 600s node --import ./test/browser/playwright-test-setup.mjs --import "$A/observe.mjs" --test --test-concurrency=1 --test-reporter=spec --test-name-pattern='^EF-0[12]$' test/integration/engine/event-faults.test.mjs
docker run --rm --init --user 501:20 -e HOME=/tmp -e AUDIT_RUN=v801 -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 600s node --import ./test/browser/playwright-test-setup.mjs --import "$A/observe.mjs" --test --test-concurrency=1 --test-reporter=spec --test-name-pattern='^EV-07$' test/integration/engine/event-turns.test.mjs
```

Профиль Chromium назначает [штатный preload](../../../../../../../test/browser/playwright-test-setup.mjs). [Наблюдатель](observe.mjs) в Node передаёт исходные параметры запуска и создания контекста. Объекты наблюдения и время жизни принадлежат отдельным экземплярам тестов. По [guard01.log](../implementation/guard01.log) выполнены EF-01 и EF-02, по [v801.log](../implementation/v801.log) выполнен EV-07. Оба процесса вернули 0. В снимках указаны Node v22.20.0 и Chromium 141.0.7390.37. Для сопоставления со штатным исполнением используются фактические маршруты и результаты. Задержки профилированного запуска не используются как оценка скорости.

## Обработка из корня копии

```sh
A=./.cursor/tasks/0032-epic-_-engine-events/0005-task-_-acceptance/media/0000/audit
python3 -B "$A/inventory.py" suite=ea01-suite.log architecture=ea01-architecture.log registry=ea01-registry.log
python3 -B "$A/guard.py"
python3 -B "$A/workers.py"
```

[Ожидаемые имена](expected.tsv) строятся независимо от фактического журнала. [Варианты](expected-variants.tsv) заданы по входам тестов. У EW-01 второй вызов входит в EV-00. У EV-14 два default на пару режим/маршрут относятся к контролю порта и самой станции. Сравниваются имена и кратности. Для 0031 используется [принятый состав наблюдений](../../../../../0031-epic-_-workers/0006-task-_-acceptance/media/0000/implementation/suite.log). Если у теста нет диагностики по отдельным утверждениям, его завершение подтверждает выполнение проверок тела, без приписывания отдельного счётчика каждому утверждению.

Обработка полного запуска по сохранённым журналам, без повторов Docker

```sh
A=./.cursor/tasks/0032-epic-_-engine-events/0005-task-_-acceptance/media/0000/audit
python3 -B "$A/inventory.py" full=ea02-full.log
python3 -B "$A/node_counts.py" "$A/../implementation/ea02-lcov.info"
```

При разборе полного журнала исключены только три вложенных завершения из блока RUN-F7 absent-e2e snapshot evidence. Их имена сверены с тремя назначениями внутри этого же блока, результаты с отдельным итогом 3/3. Строки RUN-F7 и RUN-F8 с разделителями табуляции являются вложенными записями стенда. Внешние завершения самого теста учитываются по имени из исходника.
