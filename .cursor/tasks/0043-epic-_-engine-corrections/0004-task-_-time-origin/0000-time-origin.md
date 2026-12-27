---
type: task
status: planned
priority: high
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/analyzer, src/project, .cursor/docs/v2/factorio/selector.md, .cursor/docs/v2/modules/engine/circuit.md, .cursor/docs/v2/testing/cases.md
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-corrections.md
predecessor: ../0003-bug-_-quality-transfer/0000-quality-transfer.md
created: 2026-12-27
updated: 2026-12-27
---

# 0043/0004. Начинать TIME с нулевого тика симуляции

## Наследуемый контекст

- [Воспроизведение](#шаги-воспроизведения)
- [Контракт](#контракт)
- [Критерии](#критерии-приёмки)
- [Проверка](#проверка)

## Шаги воспроизведения

Q27 и Q50. Владелец отменил прежнее решение удалить TIME. Сохранить режим. Сейчас [Circuit](../../../../src/engine/circuit.js) допускает ненулевой origin, а [Selector](../../../../src/engine/selector.js) требует world и прибавляет смещение. [Analyzer](../../../../src/analyzer/index.js) принимает произвольное натуральное начало. В [KT-06 и KT-07](../../../../test/contract/engine/random-time.test.mjs) есть старт с 5, отказ без world и искусственный старт у предела i32.

1. В base открыть пример TM43-05 без параметров мира. Сегодня схема с TIME отклоняется.
2. В прямом API задать origin=5, dayLength=4. После первого шага сегодня выдаётся 5. Эта возможность противоречит обязательному началу с 0.

## Контракт

На шаге из t в t+1 TIME читает текущий тик прогона t. Значение `gameTick=t`, `dayTick=t % dayLength`. На границе t0 выход ещё пуст. Нулевое число в сети отсутствует. Как и прочие вычисляющие устройства, Selector публикует результат на следующей границе. Перед первым шагом и при новом прогоне счёт начинается с 0. Не использовать системное время, скорость, таймер интерфейса, отдельный счётчик или номер вызова step.

Если `world` не задан, `dayLength` равен 25 000 тиков [как на Наувисе](https://wiki.factorio.com/Selector_combinator#Function). Владелец подтвердил это значение 27.12.2026. Явно переданный прежний формат `world:{origin:0,dayLength:N}` допускает N в пределах положительного безопасного целого. Отвергать ненулевой origin, не исправлять его молча. Один источник значения по умолчанию в Engine. В Analyzer без world передать исходное отсутствие, сверить поведение и валидацию явных параметров. Сохранить смену схемы при изменении значимой длины. Для схем без TIME не добавлять новых обязательных данных.

Сохранить отказ при переполнении игрового тика i32, даже если gameTick скрыт. Длина дня сверх i32 допустима для остатка, выдача такого значения останавливает шаг атомарно. Граница идёт от [Q50](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу). Не добавлять UI для планеты или времени, поля в сохранённый проект, тестовый сдвиг тика в продукт или реальное ожидание суток.

## Критерии приёмки

- [ ] C1. По умолчанию и с коротким днём время прогона начинается с нуля, учитывает каждый выполненный тик и воспроизводится при новом запуске. TM43-01, TM43-02, KT-06.
- [ ] C2. Обе границы входов и отказ при переполнении проверены без смещения начала. TM43-03, TM43-04, KT-07, KT-08.
- [ ] C3. Полный путь из текста работает без настройки мира, явно неверное начало отклоняется. TM43-05. Все четыре исправления проверены совместно.

## План

- [ ] [0100. Проверки TM43](./0100-tests.md)
- [ ] [0200. Начинать TIME с нулевого тика симуляции](./0200-time-origin.md)

## Проверка

Вход — принятая [предыдущая задача](../0003-bug-_-quality-transfer/0000-quality-transfer.md). Написать и запустить [все кейсы](./0100-tests.md#сценарии). На 0200 и для корня обязательна [полная выборка задачи](./0100-tests.md#обязательные-проверки-для-итогового-green). Критерии C1–C3 относятся к одному исправлению. Логи по ID и решения хранить в `media/0000/`.
