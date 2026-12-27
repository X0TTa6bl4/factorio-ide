---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/project/document.test.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/document-expectations.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-project.md
created: 2026-12-26
updated: 2026-12-26
---

# 0034/0001. Открыть проект и читать точную ревизию

## Контракт

После сверки [Catalog 0028](../../0028-epic-_-catalog/0000-catalog.md) открыть в `src/project/index.js` именованную фабрику `createProject({version})`. Версию берут из `(await Catalog.open("base", load)).value.version` после проверки успеха. Фабрика синхронно возвращает [Result](../../../docs/v2/architecture/terminology.md#arch-008) с независимым экземпляром. Методы экземпляра синхронны, каждый принимает одну закрытую запись и возвращает Result. Действуют [PRJ-001–005](../../../docs/v2/modules/project/README.md) и [формы DTO](../../../docs/v2/modules/project/contract.md#project--editor-analyzer-storage).

- `create({name})` подготавливает новый Content, не активирует его. `open(Content)` целиком проверяет кандидата до замены внутри экземпляра. Успех открывает новую сессию и возвращает её Snapshot. В 0004 кандидат готовится в отдельном экземпляре до решения клиента. Не выполнять код событий. Значение factorioVersion непустое, отличие от активного каталога [информационно](../../../docs/v2/modules/storage/README.md#sto-002). Оба профиля разрешены.
- `snapshot(R)`, `read(R & Doc & Span)`, `children(R & {parentId,offset,limit})`, `findSection(R & {name})` читают только текущую R. До open для корректного запроса — not-ready. Иной проект, сессия либо ревизия — stale. Выходы отделены от состояния, прежние снимки остаются прежними. Публикуются только данные. Новые правки появятся в 0002.
- ID узлов имеют вид sN или fN по типу, N — положительная десятичная запись без ведущих нулей. Не терять точность при сравнении и последующем увеличении. Проверять имя папки и проекта после trim, хранить исходную строку. Уникальность имён разделов во всём дереве без учёта регистра, поиск только по точному имени. Имя раздела целиком соответствует [PRJ-003](../../../docs/v2/modules/project/README.md#prj-003).
- При неверной форме, диапазоне, индексе, нарушении структуры Content — invalid-input. Ошибка имени — invalid-name, совпадение имён разделов — duplicate-name, повтор ID узла — duplicate-id. Синтаксически допустимый, но отсутствующий ID раздела — unknown-id, папка вместо раздела — invalid-input, недоступный родитель или раздел в роли родителя — invalid-parent. Для именованных ограничений дерева действуют специальные [коды](../../../docs/v2/modules/project/README.md#prj-004). Каждая ошибка оставляет прежнее состояние.
- В 0300 расширить [политику импортов](../../0028-epic-_-catalog/0001-task-_-profile/0300-policy.md) только самостоятельным корнем Project с внутренними связями без циклов. Сохранить границы уже подключённых библиотек и точек запуска.

## Критерии приёмки

- [ ] C1. Новый проект, закрытая форма, кандидат, идентичность и проверка дерева до замены. PD-01–07 в 0200.
- [ ] C2. Снимок, границы чтения, поиск, точные версии и независимые данные. PD-08–13 в 0200.
- [ ] C3. Изолированный корень Project и полный граф. PA-01, architecture и registry в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Открыть сессию и выдать проверяемые данные](./0200-document.md)
- [ ] [0300. Проверить изоляцию Project](./0300-policy.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
