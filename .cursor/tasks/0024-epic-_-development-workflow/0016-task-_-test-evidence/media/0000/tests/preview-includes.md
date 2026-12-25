# Состав preview TESTS 0016 (launch 2, попытка 1, review 7)

Управляющий: включить в preview **все** пути ниже (без изменяемого продукта workflow/dev). Digest — после `test_manifest.py preview`.

Манифест общего плана указывает `0100-tests.md`, не корень `0000-test-evidence.md`.

Каталог `test/fixtures/architecture/samples` входит целиком.

| # | Путь |
|---|---|
| 1 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/0100-tests.md` |
| 2 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-01.md` |
| 3 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-02.md` |
| 4 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-03.md` |
| 5 | `.cursor/scripts/tests/test_w16.py` |
| 6 | `.cursor/scripts/tests/w16_support.py` |
| 7 | `.cursor/scripts/tests/test_w06.py` |
| 8 | `.cursor/scripts/tests/test_w07.py` |
| 9 | `.cursor/scripts/tests/test_w15.py` |
| 10 | `.cursor/scripts/tests/test_workflow.py` |
| 11 | `.cursor/scripts/tests/w01_support.py` |
| 12 | `.cursor/scripts/tests/w02_support.py` |
| 13 | `.cursor/scripts/tests/w03_support.py` |
| 14 | `.cursor/scripts/tests/w04_support.py` |
| 15 | `.cursor/scripts/tests/w05_support.py` |
| 16 | `.cursor/scripts/tests/w06_support.py` |
| 17 | `.cursor/scripts/tests/w07_support.py` |
| 18 | `.cursor/scripts/tests/w13_support.py` |
| 19 | `.cursor/scripts/tests/w15_support.py` |
| 20 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/fixtures/plan-w16-two-in-file.json` |
| 21 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/fixtures/plan-field-mutations-w16.json` |
| 22 | `.cursor/tasks/0024-epic-_-development-workflow/0006-task-_-test-run/media/0000/tests/fixtures/plan-field-mutations.json` |
| 23 | `.cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/plan-ab.json` |
| 24 | `.cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/tdd-standard-baseline.json` |
| 25 | `.cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/applicability-matrix.json` |
| 26 | `test/fixtures/architecture/samples` |
| 27 | `test/fixtures/architecture/expected.mjs` |
| 28 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/contract-coverage.md` |
| 29 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/preview-includes.md` |

Точный `--include` для preview:

```
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/0100-tests.md
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-01.md
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-02.md
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-03.md
--include .cursor/scripts/tests/test_w16.py
--include .cursor/scripts/tests/w16_support.py
--include .cursor/scripts/tests/test_w06.py
--include .cursor/scripts/tests/test_w07.py
--include .cursor/scripts/tests/test_w15.py
--include .cursor/scripts/tests/test_workflow.py
--include .cursor/scripts/tests/w01_support.py
--include .cursor/scripts/tests/w02_support.py
--include .cursor/scripts/tests/w03_support.py
--include .cursor/scripts/tests/w04_support.py
--include .cursor/scripts/tests/w05_support.py
--include .cursor/scripts/tests/w06_support.py
--include .cursor/scripts/tests/w07_support.py
--include .cursor/scripts/tests/w13_support.py
--include .cursor/scripts/tests/w15_support.py
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/fixtures/plan-w16-two-in-file.json
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/fixtures/plan-field-mutations-w16.json
--include .cursor/tasks/0024-epic-_-development-workflow/0006-task-_-test-run/media/0000/tests/fixtures/plan-field-mutations.json
--include .cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/plan-ab.json
--include .cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/tdd-standard-baseline.json
--include .cursor/tasks/0024-epic-_-development-workflow/0007-task-_-evidence/media/0000/tests/fixtures/applicability-matrix.json
--include test/fixtures/architecture/samples
--include test/fixtures/architecture/expected.mjs
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/contract-coverage.md
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/preview-includes.md
```

Доказательства прогона: [media/0000/tests/runs/0100/7-w16/](runs/0100/7-w16/).