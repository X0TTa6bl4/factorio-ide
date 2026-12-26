---
type: task
status: done
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js, src/engine/index.js, src/engine/simulation.js, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, data/signal-catalog/2.1.24, test/unit/signal-catalog, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/check-coverage.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs, tools/signal-catalog, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18, tools/factorio-catalog/runtime-probe, test/browser/playwright-test-setup.mjs
parent: ../0000-engine-circuit.md
predecessor: ../0003-task-_-simulation/0000-simulation.md
created: 2026-12-26
updated: 2026-12-26
---

# 0029/0004. Приёмка Circuit и первых тиков

## Контракт

После принятия задач 0001–0003 на одной версии выполнить итоговую проверку [эпика](../0000-engine-circuit.md). Один неделимый результат — доказанный допуск текущего объёма. Новые продуктовые правки и написание ещё одного набора тестов сюда не входят. При дефекте вернуть конкретное несовпадение владельцу и после исправления повторить затронутые проверки на конечной версии.

## Критерии приёмки

- [x] A1. Подтверждены границы сборки и неизменяемая топология. EC-01–EC-12, ET-08.
- [x] A2. Каналы разделены по типу, имени и качеству, видны суммы и реальные вклады. EN-01–EN-09, ET-03, ET-09–ET-12.
- [x] A3. Шаги и прогоны независимы, задержка составляет один тик. ET-01–ET-08.
- [x] A4. Пройдены suite, architecture, registry, full и audit. Состав, версии, состояние дерева, покрытие и ограничения подтверждены.

## Проверка

Запустить последовательно из корня. В первом блоке первая команда — `suite`, вторая — `full`. Отдельно обязательны проверки `architecture` и `registry` ниже. В suite входят CP-00–CP-10, CC-00–CC-08, CS-00–CS-10. Из [0028](../../0028-epic-_-catalog/0004-task-_-acceptance/0000-acceptance.md) приходят 31 тест. Добавить EC-00–EC-12, EN-00–EN-09, ET-00–ET-12. Итого 67 тестов в шести новых файлах. Сверх этого обязательны все проверки шести файлов регрессии исходного снимка. CA-01–CA-04 и RUN-F4 проверяются командами architecture, registry и full отдельно от suite. Проверить завершение каждого теста, без пропусков, отмен и подмены одинаковым количеством.

```sh
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs
./dev/f-logic --timeout 1800 test:full
```

- [0001. Проверить Definition и собрать неизменяемую топологию](../0001-task-_-circuit/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0002. Вычислить границу 0 и разнести вклады по сетям](../0002-task-_-networks/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0003. Провести атомарные тики через публичный JS API](../0003-task-_-simulation/0100-tests.md#обязательные-проверки-для-итогового-green)

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

### Ручная проверка audit

1. A1. Сверить итоговую пару из 0028, корректный граф и один повреждённый поздний выход. Проверить последующий шаг у сохранённого экземпляра.
2. A2. Прочитать +1/−1 и +2/−2 при одинаковой сумме 0. Проверить также отсутствие частей при удалении строки и оба типа бочки.
3. A3. Проверить E02 в двух порядках. Отличить 5 от преждевременного 25. После 100 шагов первого прогона второй всё ещё на границе 0. Повторить отказ до начала.
4. Проверить отсутствие обратных импортов, дополнительных вычислителей для тестов и второго производственного пути. По коду проверить, где объединены две причины активации одного устройства. ET-03 подтверждает значения, счётчик вызовов и полный учёт E08 требуются в 0033. Сверить перечень исходников с отчётом c8, включая неисполненные ветви. Не засчитывать стенд за проверку в Worker.

В журнале audit зафиксировать снимок всех входов full, фактическое дерево, перечень выбранных файлов и имён, соответствие принятой версии всех задач и дать результат каждого пункта и источник наблюдения. Число проверок равно числу выполненных пунктов. Приложить команды, имена, фактические результаты и материалы ревью в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства). Для архитектурного решения предъявить проверенную версию и границы допуска.
