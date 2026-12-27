---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
created: 2026-12-26
updated: 2026-12-27
---

# 0035/0001. Разобрать конфигурацию и проверить устройства

## Контракт

После [сверки входов](../0000-analyzer.md#входы-и-исполнители) создать `src/analyzer/index.js` с `createAnalyzer({catalog,world?}) → Result` экземпляра на одну сессию. Catalog — реальный экземпляр, world — неизменяемая копия [параметров мира](../../../docs/v2/modules/engine/circuit.md#вход-engine) от хоста по [Q27 и Q30](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу). Не менять Content, не назначать вымышленного дня. Методы принимают указанные аргументы, возвращают Result. Долгая работа через Promise с Result. В этом шаге требуется snapshot одного раздела без событий. Несколько разделов, изменения и resolve появятся в 0002, события в 0003.

- `snapshot(Snapshot)` проверяет полную закрытую форму и принимает подтверждённую базу с результатом null. Повтор той же базы безопасен. До базы — not-ready. Старая R и чужой Scope дают stale, неверная форма — invalid-input. `analyze(R,profile,version)` работает с текущей R и активными данными Catalog. Несоответствие профиля проекту или Catalog — invalid-input, неизвестная версия активной базы Catalog — unsupported-version. factorioVersion файла информационно. [Analysis](../../../docs/v2/modules/analyzer/README.md#anl-003) появляется только при завершённой проверке. На каждом результате новый analysisId.
- Использовать [язык V2](../../../docs/v2/stage-2.md#2-редактор-и-анализ). Идентификатор целиком `[A-Za-z_][A-Za-z0-9_]*`. Имя пользовательского объекта и тип различаются. Проверять повтор имён без учёта регистра, ссылки по точному написанию. Типы и операции пишутся строго, запятые между полями и элементами обязательны, последняя допустима. Вложенные записи закрытые. Проверять числовые пределы по схеме конкретного поля. Первичные типы, варианты полей и операции получать через публичные описания Engine. Переводить пути через getByKey(type,key), затем проверять канал через validateSignal. Meta остаются отдельными значениями в разрешённых позициях.
- Построить нормализованную [Definition](../../../docs/v2/modules/engine/circuit.md), проверить её реальным Engine.createCircuit с полными Facts. Не начинать Simulation. Ошибки самого текста, включая недопустимое сочетание полей по Engine, дают успешный Analysis со status=invalid и без частичных данных. Сохранять коды Catalog и Engine, привязать JSON Pointer к исходному токену. Неверный синтаксис — invalid-syntax, повтор имени — duplicate-name, неизвестная ссылка — unknown-id, цикл — cyclic-reference, неверная форма/тип — invalid-input. Предупреждения unused-const и empty-source не блокируют схему. Проверить непустое сообщение, тип диагностики и точный Source. Ошибка передачи повреждённого DTO даёт Fault.
- В 0300 разрешить в политике только собственные связи Analyzer и чтение публичных описаний Engine и запросов Catalog через index.js. Не импортировать Project, транспорт или DOM.

## Критерии приёмки

- [x] C1. Проверяемая первая сборка, формы, ошибки и границы. AC-01–05, AC-10–12 в 0200.
- [x] C2. Реальный каталог, качество, тип и нормативные значения. AC-06–09 в 0200.
- [x] C3. Полнота и изоляция графа. AA-01 в 0300.

## План

- [x] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [x] [0200. Собрать первую проверенную Definition](./0200-configuration.md)
- [x] [0300. Разрешить только публичные импорты](./0300-policy.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
