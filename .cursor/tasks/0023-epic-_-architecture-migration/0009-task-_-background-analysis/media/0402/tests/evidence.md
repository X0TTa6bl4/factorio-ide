# 0402 TESTS — возврат RUN-F4-EXEC (итерация 5)

Лимит каждой команды: `./dev/f-logic --timeout 600`. Фактическая длительность контейнера: runner-acceptance около 1 с (`duration_ms` 433), регрессия трёх файлов около 2 с (`duration_ms` 1282). TIMEOUT не было. `dev/` на этом этапе не менялся.

Исправлена только проверка RUN-F4. Малый набор `test/unit/smoke.test.mjs` и `test/module/workspace.test.mjs` запускается отдельным процессом `node dev/commands.mjs test:select` с снятым `NODE_TEST_CONTEXT`. In-process `run()` больше не используется: на журнале с recursive skip он оставался зелёным при `tests 0`.

## Манифест preview (review 5)

Те же 7 `--include`, что в review 4. Новый файл `test/fixtures/runner-acceptance/tiny-suite-journal.mjs` входит в каталог `test/fixtures/runner-acceptance`.

```sh
python3 -B .cursor/scripts/test_manifest.py preview \
  --task ".cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0402-runner-evidence.md" \
  --review 5 \
  --include test/unit/runner-selection.test.mjs \
  --include test/integration/runner-cli.test.mjs \
  --include test/integration/runner-acceptance.test.mjs \
  --include test/fixtures/runner-cli \
  --include test/fixtures/runner-selection \
  --include test/fixtures/runner-acceptance \
  --include ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/discovery-alignment.mjs"
```

**count=21**, **sha256=`d72ae3ddb1c40884b8215135c73ac12f2251ec8e5f1936d1bd4a55397f7b1e0c`**, status `ok`.

## Команды

| Прогон | Команда | Код | Исход |
|---|---|---:|---|
| runner-acceptance | `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs` | 0 | RUN-05.01, RUN-05.02, RUN-F4 **GREEN** |
| три файла | `./dev/f-logic --timeout 600 test:select --file test/unit/runner-selection.test.mjs --file test/integration/runner-cli.test.mjs --file test/integration/runner-acceptance.test.mjs` | 0 | 14 pass, 0 fail; RUN-F1–F4 **GREEN** |

Журналы: [runner-acceptance.log](./runner-acceptance.log), [three-file-regression.log](./three-file-regression.log), [run-f4-child.log](./run-f4-child.log).

Сводка ID: [id-results.json](./id-results.json).

## RUN-F4 — дочерний журнал

Путь, имя, исход. Оба файла малого набора имеют pass. `ℹ tests 13`, `ℹ pass 13`, `ℹ fail 0`. Предупреждения recursive skip нет.

Контроль отказа в том же тесте, без запуска CLI:

- журнал с `run() is being called recursively within a test file. skipping running files` → `recursive-skip`;
- `ℹ tests 0` и `ℹ pass 0` при чужом `✔ RUN-F4` → `tests-0`, `pass-0` и `missing-pass` обоих файлов;
- pass только у smoke → `missing-pass:test/module/workspace.test.mjs`.
