---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md
tests: test/module/editor/history.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/browser/smoke.test.mjs, test/ui-component/editor/window.test.mjs, test/fixtures/editor, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-editor.md
predecessor: ../0001-task-_-history/0000-history.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0002. Показать и изменить окно текста

## Контракт

После [0001](../0001-task-_-history/0000-history.md) подготовить публичный модуль `src/editor/view.js` с `mountEditor(container,handlers)`. У него есть setData, patch, destroy. Применить [действующую разметку](../../../../ui/components/code-editor.html), [подсказки](../../../../ui/components/suggest.html) и стили fl-. В этой задаче нужны окно и ввод. Меню на подлинной помощи появится в 0004. Клиентский модуль не импортирует ядро с полным текстом, Application, Workers, Project или Analyzer.

### Окно

- При setData принимать ограниченную модель. Обязательны Scope, D, localSeq, идентификатор подключения, версия окна, абсолютная длина в UTF-16, полуинтервал и текст фрагмента, номер первой логической строки, View, настройки переноса и размера шрифта и состояние доступности. Длина текста равна длине полуинтервала. Проверять границы абсолютных позиций. Для обратного выделения не терять порядок anchor и head. Текст и подписи вставлять безопасно как текст.
- При patch сверять личность документа, подписку и базовую версию до любой мутации. Последовательное изменение обновляет только затронутое. Прежняя выдача игнорируется, разрыв требует одного актуального окна от владельца. Повтор снимка не вызывает команд. При смене документа сохранить View и закрыть прежние подписки. После destroy нет таймеров, обработчиков и наблюдателей. На одной странице два независимых экземпляра.
- Переданные callbacks получают намерения ввода с изменениями и позицией, смены View, запроса окна, Undo/Redo и необходимости актуального снимка. Действия пользователя идут по одному пути с клавиатуры и кнопки. Позиции в командах абсолютные. При прокрутке и переходе запрашивать видимый диапазон с ограниченным запасом, в том числе внутри длинной строки без переноса. Сохранить нативное редактирование без полного чтения на каждом символе. Номера логических строк не зависят от переноса. Отображение не должно менять исходник.
- Текущая композиция видна сразу. Промежуточные события не дают отдельных записей в историю, завершение даёт одну группу, отмена сохраняет прежнее значение. Во время IME не вставлять подсказку, не форматировать, не принимать Enter за дополнительную строку. При обычной печати поддержать пары круглых, квадратных и фигурных скобок и кавычек в уместном контексте. Вставка через буфер не запускает автопары и форматирование. Реальное подключение к истории в 0003.

### Каталог

Использовать [общее оформление и два маршрута](../0000-editor.md#проверка-каталога). В `ui/scripts/catalog.js` подключить тот же view.js через собственную сборку стенда с именованными данными из `ui/fixtures/editor/`, переключением без перезагрузки, изменением данных, сбросом и журналом callbacks. Сохранить имеющиеся проверки [каталога](../../../../ui/tests/check.mjs), встроить настоящее поле, исключить дублирование прежних обработчиков в widgets.js. Существующие автономные образцы, не мигрирующие здесь, продолжают работать.

## Критерии приёмки

- [ ] C1. Компонент и каталог, два экземпляра, фокус, версии, граф. EI-01–07 и EG-02 в 0200.
- [ ] C2. Ввод, композиция, позиции, пары и прокрутка. EI-08–13 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Показать один модуль в каталоге и изолированном тесте](./0200-window.md)
- [ ] [0300. Передать правку нативного поля](./0300-input.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
