# 0100 — TESTS rev.01

**Этап:** TESTS (остановка до ревью Grok `grok-0100-tests-01.md`).  
**Предшественник:** [0008 closure](../0008-task-_-interactive-ui-catalog/media/0008-task-closure-summary.md).

## Содержательные изменения

| Файл | Изменение |
|---|---|
| `test/module/analysis-controller.test.mjs` | **CUT-01.01–01.03**, реестр, контроль заглушки |
| `test/fixtures/analysis-controller/*` | `clock`, `transport`, `harness`, `expected` |
| `src/modules/analysis-controller/application/index.mjs` | Заглушка `ANALYSIS_CONTROLLER_STUB_MARKER` (контракт импорта) |
| `dev/runner-test-registry.mjs` | Область `network-panel` для analysis-controller |

## Контракт probe (ожидается на IMPLEMENTATION)

`createAnalysisController({ clock, transport, heavyDebounceMs, sessionId })` — методы:

| Метод | Назначение |
|---|---|
| `confirmGraph({ at, revision, label })` | Подтвердить граф A |
| `notifyInput({ at, label, sectionId, graphChanged, text, revision })` | Ввод → немедленный `transport.checkSection` при изменении |
| `revertToConfirmedGraph({ at })` | Отмена запланированного heavy |
| `runExplicitInspect({ at })` | Явный heavy без ожидания дедлайна |
| `setActiveSection(sectionId)` | Активная область для публикации |
| `flushDueTimers({ at })` | Срабатывание таймеров на fake-часах |
| `readTelemetry()` | `{ heavyDueAt, publishedGraphKey, publishedSectionId, activeSectionId, disposed }` |
| `dispose()` | Снятие таймеров и pending |

Транспорт: `checkSection`, `inspectProject` (Promise), `resolveHeavy` — только в фикстуре.

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/module/publications.test.mjs
```

| Срез | Результат |
|---|---|
| Всего | **27/30** (5 analysis: 2✔/3✖ + 11 workspace + 14 publications) |
| RED | **CUT-01.01–01.03** — заглушка `createAnalysisController` |
| GREEN | реестр, контроль заглушки, регрессия workspace/publications |
| Журнал | [analysis-controller-red-0100-tests.log](./analysis-controller-red-0100-tests.log) |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0100-analysis-deadline.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/analysis-controller.test.mjs \
  --include test/fixtures/analysis-controller \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-controller/application/index.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `56cec292343eea69765ca9d504dbd1df23ced064fcd388bf5131dab97aea6c44` |
| Файлов | 7 |
| `save` | После `grok-0100-tests-01.md` PASS |

Коммит не выполнялся.