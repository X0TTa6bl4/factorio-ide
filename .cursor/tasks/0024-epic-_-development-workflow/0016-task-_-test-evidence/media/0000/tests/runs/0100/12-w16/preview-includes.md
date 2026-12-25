# Preview TESTS 0016 · launch 2 · попытка 6 · review 12

Образец: [0015 preview-includes](../../../../../../0015-task-_-cli-lifecycle/media/0000/tests/preview-includes.md). Продукт и корень `0000-test-evidence.md` вне манифеста. Состав входов как [11-w16](../11-w16/preview-includes.md), кроме пути этого файла.

| # | Путь |
|---|---|
| 1–32 | как [8-w16/preview-includes.md](../8-w16/preview-includes.md) строки 7–38 |
| 33 | `.cursor/tasks/0024-epic-_-development-workflow/0002-task-_-validation/media/0000/tests/fixtures/requirements-stand.json` |
| 34 | `.cursor/tasks/0024-epic-_-development-workflow/0002-task-_-validation/media/0000/tests/fixtures/decision-valid.json` |
| 35 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/workflow-base.json` |
| 36 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/admission-fixed.json` |
| 37 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/test-event-handler.json` |
| 38 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-reviews-fixed.json` |
| 39 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-manifest-fixed.json` |
| 40 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-external-fixed.json` |
| 41 | `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/transition-forbidden-edges.json` |
| 42–58 | как 8-w16 строки 39–56 |
| 59 | `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0100-tests.md` |
| 60 | `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-01.md` |
| 61 | `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-02.md` |
| 62 | `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-03.md` |
| 63 | `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/runs/0100/12-w16/preview-includes.md` |

Полный `--include` (копировать в manifest preview):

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
--include .cursor/scripts/tests/test_w02.py
--include .cursor/scripts/tests/test_w04.py
--include .cursor/scripts/tests/test_w05.py
--include .cursor/scripts/tests/test_w08.py
--include .cursor/scripts/tests/w01_support.py
--include .cursor/scripts/tests/w02_support.py
--include .cursor/scripts/tests/w03_support.py
--include .cursor/scripts/tests/w04_support.py
--include .cursor/scripts/tests/w05_support.py
--include .cursor/scripts/tests/w06_support.py
--include .cursor/scripts/tests/w07_support.py
--include .cursor/scripts/tests/w08_support.py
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
--include .cursor/tasks/0024-epic-_-development-workflow/0002-task-_-validation/media/0000/tests/fixtures/requirements-stand.json
--include .cursor/tasks/0024-epic-_-development-workflow/0002-task-_-validation/media/0000/tests/fixtures/decision-valid.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/workflow-base.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/admission-fixed.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/test-event-handler.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-reviews-fixed.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-manifest-fixed.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/port-external-fixed.json
--include .cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/media/0000/tests/fixtures/transition-forbidden-edges.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/admission-decision.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/admission-fixed.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/requirements-stand.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/decision-valid.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/workflow-base.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/review-summary-pass.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/budget-sequences.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-package-complete.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-package-incomplete.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-summary-pass.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-summary-changes.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-summary-conflict-blocked.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-summary-x-pass.json
--include .cursor/tasks/0024-epic-_-development-workflow/0008-task-_-reviews/media/0000/tests/fixtures/review-origin-sequences.json
--include .cursor/tasks/0024-epic-_-development-workflow/0005-task-_-assignments/media/0000/tests/fixtures/assignment-profiles.json
--include .cursor/tasks/0024-epic-_-development-workflow/0005-task-_-assignments/media/0000/tests/fixtures/register-identity-mutations.json
--include .cursor/tasks/0024-epic-_-development-workflow/0005-task-_-assignments/media/0000/tests/fixtures/workflow-config-a.json
--include .cursor/tasks/0024-epic-_-development-workflow/0005-task-_-assignments/media/0000/tests/fixtures/workflow-config-b.json
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0100-tests.md
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-01.md
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-02.md
--include .cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-03.md
--include .cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/runs/0100/12-w16/preview-includes.md
```
