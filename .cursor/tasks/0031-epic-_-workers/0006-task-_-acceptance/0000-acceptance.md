---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, timing, full, audit
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, test/unit/signal-catalog, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18, dev/check-coverage.mjs
parent: ../0000-workers.md
predecessor: ../0005-task-_-event-port/0000-event-port.md
created: 2026-12-26
updated: 2026-12-26
---

# 0031/0006. Приёмка транспорта и границы EventWorker

## Контракт

После [0005](../0005-task-_-event-port/0000-event-port.md) проверить [общую версию эпика](../0000-workers.md#версии-и-регрессия). До запуска сверить фактические входы всех задач и шагов по context. Доказать транспортные свойства в обоих режимах и прямой стык с действующим Engine. Продуктовые правки и исправления тестов остаются у владельцев. При смене входа повторно принять затронутые проверки и результаты.

## Критерии приёмки

- [ ] C1. K14, C01–05. Реальное прекращение работы, пороги P05 и границы очереди доказаны отдельно от времени реакции.
- [ ] C2. C08–15. Корреляция, восстановление, потеря исполнителя и освобождение ресурсов подтверждены на портах. На месте будущих ролей явно указаны подстановки.
- [ ] C3. K08 и K16 в пределах [0031](../0000-workers.md#границы). Сигналы и вклады совпадают с прямым API. Подтверждён отказ до передачи гостю. Все шесть проверок соответствуют одному принятому составу.

## Проверка

`suite` включает 58 статических тестов новых пяти файлов и все 17 файлов [приёмки 0030](../../0030-epic-_-engine-devices/0006-task-_-acceptance/0000-acceptance.md#проверка) целиком. Каждое имя и вариант сверить с планами и фактическим терминальным результатом. Для интеграций отдельно проверить исполнение обеих конфигураций, действительные Worker и [production](../0000-workers.md#браузерный-стенд) при обычном и полном запуске.

| Критерий | Обязательный набор | Фактическое наблюдение |
|---|---|---|
| C2 | [WP-00–12](../0001-task-_-protocol/0100-tests.md#тест-кейсы) | Запись владельца, журнал применения и порядок Ack |
| C2 | [WL-00–11](../0002-task-_-lifecycle/0100-tests.md#тест-кейсы) | Прямые адресаты, новые эпохи, подтверждённый префикс и число запусков |
| C1 | [WC-00–09](../0003-task-_-cancellation/0100-tests.md#тест-кейсы) | Чтения у владельца, 1+1 и отказ при полном старом проходе |
| C2, C3 | [WS-00–11](../0004-task-_-simulation/0100-tests.md#тест-кейсы) | E02, SUB и изменения вкладов на фактическом шаге. При lost старый результат отброшен |
| C2, C3 | [WE-00–10](../0005-task-_-event-port/0100-tests.md#тест-кейсы) | Допустимые фазы, ноль обработок чужой команды, внешний срок и отзыв порта |

В порядке команд ниже выполнить `suite`, `architecture` целиком с CA-01–04 и WA-01–03, `registry` с точным именем RUN-F4 и `full` со всеми обнаруженными тестами. До каждого запуска соблюдать [TST-008](../../../docs/v2/testing/acceptance.md#tst-008). Сопоставлять файлы, имена, профили, повторы и исходы по фактическим событиям. Пропуск, дублирование вместо другого имени и недоступный режим оставляют проверку открытой.

```sh
./dev/f-logic --timeout 1800 test:select --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 1800 test:full
```

Для `timing` предъявить [отдельную WM-01](../0003-task-_-cancellation/0100-tests.md#отдельный-замер-p05) с исходными измерениями и валидным контролем. При неизменных входах, составе и условиях использовать уже принятый результат 0003/0300. При изменении затронутых входов повторить по указанной команде отдельно от полного прогона, без параллельных контейнеров и нагрузки.

### Ручная проверка audit

1. C1. По WC-02, WC-05 и WC-09 сопоставить сигнал, обработку элементов после него и первую актуальную работу. Скрытие выдачи при N чтениях обязано нарушать бюджет. Сверить обе временные серии с журналами режимов.
2. C2. Сравнить WP-09 и WE-08. Потеря Ack после принятия ответа сохраняет один эффект. Неизвестный исход доменного commit прекращает прогон. В WL-05 и WS-11 подтвердить закрытие прежних портов и неприменение старого результата к тому же UUID проекта.
3. C3. По WS-02–04 сверить C=5 до 25, B=8 при SUB и обе части нулевой суммы. Подтвердить отдельное чтение реального экземпляра после шага, прямой путь Definition и отсутствие её копии на странице. По WE-04 и WE-06 проверить, что инертный получатель не видел запрещённой команды.
4. Сверить полный граф импортов с фактическими файлами, составом c8 и отдельными запусками Worker. Указать недостающие данные покрытия. Отделить испытание канала от исполнения Event, восстановления истории, измерений на телефоне и интеграции с Project, Analyzer, Editor, Application, Storage и Drive. Зафиксировать оставшиеся проверки по [карте владельцев](../0000-workers.md#границы).

В журнале audit четыре отдельных исхода с привязкой к версии, шагам и доказательствам. Сохранить исходные логи, команды, режимы, версии и результат проверки состава в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства). Предъявить фактическую версию независимому ревью и архитектору.
