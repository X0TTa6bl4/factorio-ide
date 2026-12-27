---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/analyzer/configuration.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/topology.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0001-task-_-configuration/0000-configuration.md
created: 2026-12-26
updated: 2026-12-27
---

# 0035/0002. Разрешить области сетей и сохранить адреса

## Контракт

После [0001](../0001-task-_-configuration/0000-configuration.md) принимать все разделы и `change(acceptedChange)`, где аргумент — точный успешный value [из 0034](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#прямые-получатели), ответ null внутри Result. Первичная база — snapshot. Изменения применяются атомарно с проверкой точной S, previous, r и версий D. При разрыве вернуть base-mismatch до изменения, получить свежий snapshot и продолжить. Устаревшая публикация — stale, повреждённая форма — invalid-input. Повтор до транспортного Ack не меняет зеркало. Не переносить данные между экземплярами с разными Scope.

- Выполнить [ANL-002–004](../../../docs/v2/modules/analyzer/README.md#anl-002) и [порядок адресации](../../../docs/v2/stage-4-analysis.md#язык-и-адресация). Обойти по дереву сначала все обычные регистрации по цвету, точному имени и области. У общей сети sectionId=null, source первого упоминания. На интерфейс передавать symbols и sources в порядке исходников. `resolve(analysisId,Target)` возвращает актуальный Source для deviceId, networkId, direction и color. По прежнему analysisId — stale, при отсутствии однозначной цели — unknown-id. Не изобретать отсутствующий порт.
- Сохранять идентичность при доказуемой преемственности. Новые ID при слиянии, разделении, принятом исчезновении и повторном создании. При эквивалентности сохранять schemeId, обновлять analysisId и исходные координаты. Учитывать параметры мира, профиль, Facts и значимый порядок. Ошибочный ввод блокирует свою публикацию схемы, не уничтожает последнюю корректную идентичность. Неоднозначное соответствие не переносить автоматически.
- Учитывать изменения областей и всех зависимых разделов при смене порядка, имени и состава. Повторно использовать пригодный разбор по документу, версии языка и профилю, не переносить устаревшее разрешение ссылок. Продолжение для событий в 0003.

## Критерии приёмки

- [x] C1. Области, цвета и регистрация. AN-01–04 в 0200.
- [x] C2. Идентичность, адреса и эквивалентность. AN-05–09 в 0200.
- [x] C3. Непрерывная доставка, ресинхронизация и независимое сравнение. AN-10–12 в 0200.

## План

- [x] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [x] [0200. Проверить идентичность и переходы](./0200-topology.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [ANL-002](../../../docs/v2/modules/analyzer/README.md#anl-002)
- [ANL-004](../../../docs/v2/modules/analyzer/README.md#anl-004)
- [ANL-007](../../../docs/v2/modules/analyzer/README.md#anl-007)
- [Язык и адресация](../../../docs/v2/stage-4-analysis.md#язык-и-адресация)
- [0034/0004. Прямые получатели](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#прямые-получатели)
- [Project → Editor, Analyzer, Storage](../../../docs/v2/modules/project/contract.md#project--editor-analyzer-storage)
- [0035/0001. Контракт](../0001-task-_-configuration/0000-configuration.md#контракт)
- [0035/0001/0100. Тест-кейсы](../0001-task-_-configuration/0100-tests.md#тест-кейсы)
