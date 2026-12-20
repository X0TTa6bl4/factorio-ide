# 0400 — IMPLEMENTATION: полнота discovery и охрана

**Этап:** IMPLEMENTATION (остановка до ревью Grok).  
**TESTS PASS:** `grok-0400-tests-01.md`, манифест `d4d71455269deb13151dc625472418815d034260ca6af38a9131411573c1377d`.

## Код

| Путь | Изменение |
|---|---|
| `dev/runner-acceptance.mjs` | `auditRunnerDiscovery`, `auditRunnerGuards` (оценка через фикстурные evaluators + alignment 0001) |
| `ui/tests/server.mjs` | Маршруты `/pages/` для импорта `settings-screen` в UI-check |
| `ui/tests/check.mjs` | Ожидание 38 фрагментов `[data-loaded='true']` (было 32) |

Утверждённые тесты RUN-05 не менялись.

## RUN-05

| ID | Результат | Журнал |
|---|---|---|
| RUN-05.01 | GREEN | [0400-implementation-combined-green.log](./0400-implementation-combined-green.log) |
| RUN-05.02 | GREEN | тот же |

## Рубежи набора

| Режим | Команда | Итог |
|---|---|---|
| Быстрый | `./dev/f-logic test` | 856 pass — [0400-implementation-test-fast.log](./0400-implementation-test-fast.log) |
| Целевой | `test:select` (4 файла RUN) | 12 pass — [0400-implementation-test-select.log](./0400-implementation-test-select.log) |
| Полный | `./dev/f-logic test:full` | **1172/1172** — [0400-implementation-test-full-run2.log](./0400-implementation-test-full-run2.log) |

Первый полный прогон: 1171/1172 (флейк `display-settings.test.mjs`, повтор кейса — GREEN). Принятый рубеж — run2.

| Охрана | Команда | Итог |
|---|---|---|
| c8 | `node dev/check-coverage.mjs` после `test:full` | GREEN — [0400-implementation-check-coverage.log](./0400-implementation-check-coverage.log) |
| UI | `f-logic-ui-check:1.56.1` | GREEN — [0400-implementation-ui-check.log](./0400-implementation-ui-check.log) |

## Сверка с 0001

Legacy-реестр: `0001/.../discovery-registry-isolated-snapshot.json` (156 файлов, 1143 кейса). Новые файлы раннера 0002 перечислены отдельно в `test/fixtures/runner-acceptance/constants.mjs`. Контроли: [verify-runner-acceptance-discovery-control.json](./verify-runner-acceptance-discovery-control.json).

Команды для эпиков 0003–0012: [runner-commands-0003-0012.md](./runner-commands-0003-0012.md).

## Манифест

`python3 -B .cursor/scripts/test_manifest.py check --task …/0400-runner-acceptance.md` → `status: ok`, sha `d4d71455…`.

**Стоп** — ревью Grok → `media/grok-0400-implementation-01.md`.