# Отчёт исполнителя 0034/0001/0100 (TESTS, попытка 1)

Подготовлена накладка в `media/0100/preparation/` поверх базы `611bd5e`. Прогоны не выполнялись (Docker занят 0030/0006).

## Файлы

См. список в ответе управляющему.

## Ожидаемое RED

- `src/project/index.js` отсутствует: PD-01–13 и PA-01 (часть про изолированный sandbox) до реализации/0300.
- PA-01: `assertProjectSandboxClean` рассчитан на политику Project после 0300; до неё срабатывает отклонение «политика» на допустимом тройном образце.

## Промоция перед прогоном

```sh
PREP=".cursor/tasks/0034-epic-_-project/0001-task-_-document/media/0100/preparation/test"
cp "$PREP/module/project/document.test.mjs" test/module/project/
cp "$PREP/fixtures/project/"* test/fixtures/project/
cp "$PREP/unit/architecture.test.mjs" test/unit/architecture.test.mjs
cp "$PREP/fixtures/runner-acceptance/expected-cleaned-suite.mjs" test/fixtures/runner-acceptance/expected-cleaned-suite.mjs
mkdir -p test/module/project test/fixtures/project
```