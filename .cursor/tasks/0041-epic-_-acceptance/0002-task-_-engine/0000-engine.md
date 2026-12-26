---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: api, reference, pages
files: src, ui, pages, index.html, data/signal-catalog/2.1.24, data/v1-control, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, .cursor/docs/v2/testing, .cursor/docs/v2/compatibility.md, .cursor/docs/v2/publication.md, .cursor/docs/v2/stage-2.md, .cursor/docs/v2/stage-6-review.md, dev/Dockerfile, dev/architecture-import-boundaries.mjs, dev/browser-test-profile.mjs, dev/check-coverage.mjs, dev/commands.mjs, dev/entrypoint.sh, dev/f-logic, dev/package-lock.json, dev/package.json, dev/run-targeted-browser.mjs, dev/runner-acceptance.mjs, dev/runner-browser-env.mjs, dev/runner-cli.mjs, dev/runner-selection.mjs, dev/runner-test-registry.mjs, dev/server.mjs, dev/test-execution-reporter.mjs, dev/test-execution.mjs, dev/test-plan-cli.mjs, dev/test-plan.mjs, dev/test-select.mjs, dev/versions.env, dev/sample, dev/smoke, test
parent: ../0000-acceptance.md
predecessor: ../0001-task-_-inventory/0000-inventory.md
created: 2026-12-26
updated: 2026-12-26
---

# 0041/0002. Сверить E01–E12 через прямой API и рабочие страницы

[Условия проверки](../0000-acceptance.md#порядок-проверки) · [Версия](../0001-task-_-inventory/0300-freeze.md) · [Команды](../0001-task-_-inventory/0100-tests.md#выполнение)

## Контракт

Принять [зафиксированные входы](../0001-task-_-inventory/0300-freeze.md#freeze). Все ветви [E01–E12](../../../docs/v2/testing/cases.md#engine-и-события) проверить на [публичном API](../../../docs/v2/modules/engine/simulation.md) и сопоставить с реальным маршрутом Analyzer каждой поддержанной формы. На обеих страницах провести одни и те же тексты через анализ и штатную симуляцию, сверить доступные пользователю эффекты. Недопустимый внутренний DTO и случай без текстового представления проверять в точке контракта. В UI отдельно доказать ближайший реальный отказ или недоступность команды.

## Проверка

### api

Назначенная выборка полностью по всем именам из ведомости, включая прежние контроли. На [двух профилях](../../0028-epic-_-catalog/0000-catalog.md) различать доступные каналы, данные и отказ. Сверить ожидания с [моделями устройств](../../0030-epic-_-engine-devices/0000-engine-devices.md), [настоящим EventPort](../../0032-epic-_-engine-events/0000-engine-events.md) и [историей](../../0033-epic-_-engine-history/0000-engine-history.md).

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs
```

| Группа | Что наблюдать на прямом пути и у потребителя |
|---|---|
| E01–03 | Пустые и связанные порты, оба цвета, явные сети, изоляция двух прогонов одного Circuit. Отклонить дубли ID, неверный профиль и направление до замены схемы. В A=10, B=A×2, C=B+5 границы 0,1,2 дают (10,0,0), (10,20,5), (10,20,25) в обоих порядках вычисления. Петля читает предыдущие значения. Сумма каналов переходит через границы int32, при нуле известны собственные вклады |
| E04–05 | Constant отдельно signals, sections, группы, пустой и выключенный, множитель 0,5 при 10 даёт 5. Все 11 действий Arithmetic на числах, сигналах, масках и допустимых Each. Векторы KA-02–07, включая сдвиги −1,0,31,32, нулевой делитель, переполнение MUL и состояние после ошибки |
| E06–07 | Шесть сравнений для трёх отношений, обе ветви, группы, фиксированный и скопированный выход, пустые и запретные сочетания. Все режимы Selector, равенства, порядок, индекс, удержание, пустые входы, наличие данных и границы качеств. TIME с явно переданным world через границу суток по [SA-09](../../0037-epic-_-application/0003-task-_-analysis/0100-tests.md#тест-кейсы). На странице без world требуется диагностика до запуска, без неявного значения |
| E08–10 | По [HS](../../0033-epic-_-engine-history/0004-task-_-scheduler/0100-tests.md) сверить реальные активации без причин, при одном и двух изменениях, веере, удержании, импульсе и таймере. На две причины один вызов. Пределы истории 1, 100 и пользовательский. После 101 шага при 100 возвраты до 1 и отказ без сдвига. Ветвь после Recall, перенос снимка, отказ неверного снимка, повтор двух случайных значений с того же снимка и новый seed после Reset |
| E11–12 | Наследование, super, abstract, public, сетевые адреса, очередь и повторное чтение. set 50 и pulse 100 → 150,150,150,50. После clear чужой вклад цел. Отказ последнего события оставляет поля, почту, импульсы, активации и историю. До commit возможна отмена, после него одна фиксация. Неизвестный исход даёт lost. Не смешивать discard после budget-exceeded с внешним таймаутом |

### reference

В составе api выделить [HR-01–06](../../0033-epic-_-engine-history/0003-task-_-baseline/0100-tests.md#проверки). По семенам схем 1…20, по пять на цикл, веер, разреженный и плотный входы, проверить 100 переходов каждого от границы 0. Для каждого сравнить тик, адреса, каналы, собственные вклады, активации и будущие наблюдаемые эффекты. Повторить после 50 Back и отдельно с восстановлением снимка на 50. Для RANDOM и событий сравнивать от одного Checkpoint, не использовать номер схемы как seed прогона. Проверить ручные векторы независимо от планировщика, сумм, кешей и отката Engine. В испорченной копии с тем же итогом сдвинуть одно изменение на тик и подменить одного автора нулевой суммы. Журнал reference содержит реально сверенные ряды и первое найденное расхождение каждого контроля. Не прибавлять повторно завершения HR.

### pages

Вариант `группа.адрес.режим`. Группы E01…E12, адреса root и configure, режимы atomic и cooperative. Внутри указать применимые формы и оба профиля по приёмке API. Для разрешённой схемы сверить порты и подписи до запуска, затем на контрольных границах раскрыть конкретный вклад и перейти в его исходник. Проверить различающийся выход по адресу, направлению, цвету, качеству и значению. Для недетерминированного выбора между разными прогонами сверять разрешённый набор и интервал. Точное повторение случайных значений требовать внутри одного исходного состояния.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -e ACCEPT_VARIANT=E01.root.atomic -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 600s node --test test/fixtures/acceptance/run/engine.mjs
```

Отдельно проверить [SY-01–04](../../0037-epic-_-application/0005-task-_-playback/0100-tests.md#тест-кейсы) на реальном Worker. Шаг ×3, назад, шаг, запуск, пауза, шаг и повторный запуск сохраняют runId, seed, значения, историю и единственный constructor. На контролируемой остановке после двух тиков каждого запуска ожидаются границы 1,2,3,2,3,4,5,6,7,8. На настоящих часах учитывать все фактически завершённые шаги, исключить перескок через принятый тик. После Reset следующий запуск другой. Подмена одного выхода до DOM при сохранённой метке тика обнаруживается.

## Критерии приёмки

- [ ] C1. api покрывает все применимые формы E01–E12 и их отказы до побочного эффекта. Для пропусков и смены профиля предъявлены точные основания.
- [ ] C2. reference подтверждает 2000 исходных переходов и восстановление, включая последствия на следующих шагах.
- [ ] C3. pages подтверждает наблюдаемые результаты обоих маршрутов и непрерывность прогона. По каждой группе известны соответствия тестов API и вариантов UI.
