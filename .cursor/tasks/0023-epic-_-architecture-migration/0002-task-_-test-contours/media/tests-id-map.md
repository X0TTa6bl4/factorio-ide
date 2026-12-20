# 0100 — карта ID → проверки

| ID | Источник | Команда / режим | RED или контроль |
|---|---|---|---|
| RUN-01.01 | `test/unit/runner-selection.test.mjs` | Docker `node --test … runner-selection.test.mjs` | GREEN ([runner-selection-green.log](./runner-selection-green.log)) |
| RUN-01.02 | тот же | тот же | GREEN |
| RUN-01.03 | тот же | тот же | GREEN |
| RUN-02.01 | тот же | тот же | GREEN |
| RUN-02.02 | тот же | тот же | GREEN |

Журнал RED (TESTS): [runner-selection-red.log](./runner-selection-red.log).

## 0200

| ID | Источник | Команда / режим | RED или контроль |
|---|---|---|---|
| RUN-02.03 | `test/integration/runner-cli.test.mjs` | Docker combined run | GREEN ([0200-implementation-green.log](./0200-implementation-green.log)) |
| RUN-03.01 | тот же | тот же | GREEN |
| RUN-03.02 | тот же | тот же | GREEN |

Журнал RED (TESTS): [0200-tests-red.log](./0200-tests-red.log).

## 0300

| ID | Источник | Команда / режим | RED или контроль |
|---|---|---|---|
| RUN-04.01 | `test/integration/runner-browser.test.mjs` | Docker `node --test … runner-browser.test.mjs` | GREEN ([0300-implementation-green.log](./0300-implementation-green.log)) |
| RUN-04.02 | тот же | тот же | GREEN |

Журнал RED (TESTS): [0300-tests-red.log](./0300-tests-red.log).

## 0400

| ID | Источник | Команда / режим | RED или контроль |
|---|---|---|---|
| RUN-05.01 | `test/integration/runner-acceptance.test.mjs` | Docker 12/12 + verify discovery | GREEN ([0400-implementation-combined-green.log](./0400-implementation-combined-green.log)) |
| RUN-05.02 | тот же | c8 + UI check + verify guard | GREEN ([0400-implementation-ui-check.log](./0400-implementation-ui-check.log)) |

Журнал RED (TESTS): [0400-tests-red.log](./0400-tests-red.log).