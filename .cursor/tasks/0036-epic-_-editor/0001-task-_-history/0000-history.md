---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/editor/history.test.mjs, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-editor.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0001. Сохранить историю и View каждого документа

## Контракт

По [EDT-001 и EDT-003](../../../docs/v2/modules/editor/README.md#edt-001) подготовить чистый публичный вход `src/editor/index.js`. Независимый `createEditor({scope,historyLimit?})` с положительной глубиной, по умолчанию 100 групп на документ. Обмен по [Result и D](../../../docs/v2/architecture/terminology.md#arch-007). В этом шаге использовать настоящий текст Project, обращения в фоне подключит 0003. Не требовать DOM, сеть, Workers, Analyzer или экземпляр Project в модуле.

- `attach(D,text,view?)` подключает принятый текст и возвращает дескриптор документа. По умолчанию View нулевой. Проверять направленное выделение и прокрутку. Позиции UTF-16 не разрывают пару. `setView(view)` меняет только вид. `detach()` отдаёт текущий View и закрывает подписки. Различать Scope, ID раздела и вид, не терять историю при переключении. При открытии другой сессии новый экземпляр без прежней истории.
- `input(edits,view,origin)` принимает всю группу диапазонов одной видимой базы по [правилам Patch](../../../docs/v2/modules/project/contract.md#project--editor-analyzer-storage). View относится к итогу. Успех — следующая localSeq начиная с 1. Значения origin по [форме](../../../docs/v2/modules/project/contract.md#editor--application). Сохранять правки и обратные операции с View до и после, без копии документа за каждый символ. В этом шаге читать ограниченный фрагмент результата через `read(Span)` по актуальному буферу. Успех содержит диапазон, текст, общую длину, View, D и localSeq.
- `undo(D)` и `redo(D)` готовят `{edits,view}` по активной версии. Применять через один input с соответствующим origin. Перемещать группу только при успешном применении именно этого действия. Старую подготовку отвергать после изменения текста или цели. Undo не очищает Redo. Обычный ввод открывает новую ветвь. При исчерпании history-exhausted без изменений. Новая D приходит только из решения Project в 0003. Не связывать глубину с числом подтверждённых пакетов.
- Смежные вставки typing объединять до перемещения позиции, смены выделения или отдельного действия. Прокрутка без смены позиции не разрывает группу. Вставка, композиция целиком, принятие подсказки и форматирование — отдельные группы. Неверные входы дают invalid-input, чужая или старая версия stale, обращение до подключения not-ready.

## Критерии приёмки

- [ ] C1. Подключение, версии и атомарная правка. EH-01–05, EH-12 в 0200.
- [ ] C2. Группы, история, ветвление и переключение. EH-06–11 в 0200.
- [ ] C3. Независимость модуля. EG-01 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Вести группы правок и сохранять позицию](./0200-history.md)
- [ ] [0300. Ограничить связи редактора](./0300-policy.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
