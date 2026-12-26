---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/contract/visual-scheme/scene.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/engine/circuit.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0001. Построить схему по принятому анализу

[Эпик](../0000-visual-scheme.md) · [Данные](../../../docs/v2/deferred/visual-representation.md#данные) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

До старта подтвердить базу 0041 по [условиям эпика](../0000-visual-scheme.md#доступ-к-интеграции).

На границе [ANL-003](../../../docs/v2/modules/analyzer/README.md#anl-003) собрать вход геометрии из реального дерева Project, валидного Analysis и разрешённых связей Circuit. Использовать ID, порядок дерева и исходника. Для каждого блока нужны раздел, тип, операция, диапазон объявления, реальные порты и адрес перехода, для каждой сети — цвет, область и список концов. Для перехода к блоку без проводов использовать источник объявления. Адрес порта не заменяет диапазон объявления.

Для [D3](../0000-visual-scheme.md#решения-для-проверки) у каждой общей сети сохранить все разделы с действующей глобальной регистрацией и их порты. Источник сигнала и список регистраций различать. Выбор места магистрали выполняется при раскладке.

События брать из разрешённых записей [Program](../../../docs/v2/modules/engine/events.md), различать экземпляр и место объявления унаследованного метода. Не анализировать текст вторым парсером, не создавать экземпляры и не вычислять значения. До первой успешной сборки нет сцены. При invalid сохранять последнюю корректную геометрию для просмотра по APP-009 без публикации частичного Circuit. Разрешение адресов привязано к новому analysisId даже при прежнем schemeId.

## Критерии приёмки

- [ ] C1. Точные концы портов, область и идентичность сетей подтверждены на шаге 0200. Проверки VS-01, VS-02, VS-03.
- [ ] C2. Экземпляры событий, актуальные диапазоны и отказ при ошибке подтверждены на шаге 0200. Проверки VS-04, VS-05.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Построить схему по принятому анализу](./0200-scene.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
