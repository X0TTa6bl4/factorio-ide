# 0321 · приёмка на зафиксированном SHA

## Проверенная ревизия

| Поле | Значение |
| --- | --- |
| `git rev-parse HEAD` (код и тесты) | `8bd2ccde27e5061a882bcef867a0184e2fe1bac5` |
| Ветка | `codex/editor-formatting-performance` |
| Коммиты fix-up | `f8eedfd` [0319], `8bd2ccd` [0320] поверх `fd4fe53` |
| `captureId` | `0321-8bd2ccde27e5-2026-12-10T18-11-35-641Z` |

Захват снят с **коммитнутого** дерева `8bd2ccd` (без локальных правок кода/тестов). Посторонние изменения пользователя (PNG эпика 0004 и др.) в индекс не входили.

Исторический отчёт [0314-final-acceptance.md](./0314-final-acceptance.md) остаётся справочником по критерию **876/7** на `test:full`; там же зафиксирован снимок `d90b210` с незакоммиченными правками до fix-up 0319–0320.

## Прогоны исполнителя

| Команда | exit | pass / fail / иное | Лог | `.exit` | `recordFile` |
| --- | ---: | --- | --- | --- | --- |
| `./dev/f-logic test` | **0** | 654 / 0 | [0321-test-run.log](./0321-test-run.log) | [0321-test-run.exit](./0321-test-run.exit) | [0321-test-run.record.json](./0321-test-run.record.json) |
| Профиль эпика (10 файлов) | **0** | 86 / 0 | [0321-profile-run.log](./0321-profile-run.log) | [0321-profile-run.exit](./0321-profile-run.exit) | [0321-profile-run.record.json](./0321-profile-run.record.json) |
| `test:editor-timing` code | **0** | — | [0321-timing-code-run.log](./0321-timing-code-run.log) | [0321-timing-code-run.exit](./0321-timing-code-run.exit) | — |
| `test:editor-timing` events | **0** | — | [0321-timing-events-run.log](./0321-timing-events-run.log) | [0321-timing-events-run.exit](./0321-timing-events-run.exit) | — |
| `./dev/f-logic test:full` (attempt1) | **1** | 882 / 10 (+ cancelled 1) | [0321-test-full-run.log](./0321-test-full-run.log) | [0321-test-full-run.exit](./0321-test-full-run.exit) | [0321-test-full-run.record.json](./0321-test-full-run.record.json) |
| `./dev/f-logic test:full` (**закрывающий attempt2**) | **1** | 883 / 9 (+ cancelled 1) | [0321-test-full-run-attempt2.log](./0321-test-full-run-attempt2.log) | [0321-test-full-run-attempt2.exit](./0321-test-full-run-attempt2.exit) | [0321-test-full-run-attempt2.record.json](./0321-test-full-run-attempt2.record.json) |

Журнал оркестратора захвата: [0321-capture-orchestrator.log](./0321-capture-orchestrator.log).

Манифест комплекта: [0321-acceptance-manifest.json](./0321-acceptance-manifest.json) (`captureId`, все `recordFile` для обязательных команд).

### JSON стенда (неизменяемые имена)

| Роль | Файл | `appSha` внутри |
| --- | --- | --- |
| code 1200, wrap, 1024/390 | [0321-editor-timing-code.json](./0321-editor-timing-code.json) | `8bd2ccd…` |
| events 120, 1024/390 | [0321-editor-timing-events.json](./0321-editor-timing-events.json) | `8bd2ccd…` |

Контрольные медианы (`[0]` обработчик, `[1]` второй кадр, `[3]` счётчик ввода при wrap):

| Ячейка | handler `[0]` | frame2 `[1]` | input `[3]` |
| --- | ---: | ---: | ---: |
| code / 1024 | 205.9 | 257.3 | 0 |
| code / 390 | 217.3 | 267.0 | 0 |
| events / 1024 | 124.9 | 131.8 | 1 |
| events / 390 | 171.7 | 182.6 | 1 |

## `test:full` относительно критерия 0314 / базы `407ed8b`

На **закрывающем attempt2** в секции `failing tests` разобрано **10** сценариев при **fail 9** и **cancelled 1** в сводке spec (параллельный репортёр).

Семь согласованных базовых падений — **все присутствуют** (причины совпадают с `acceptance-baseline.mjs`).

**Дополнительно** к базе (не входят в «≤7»):

| Файл | Сценарий |
| --- | --- |
| `event-page.test.mjs` | шаг доступен только после завершения проверки |
| `event-page.test.mjs` | бесконечный цикл обрывается лимитом, интерфейс отвечает |
| `global-section-ui.test.mjs` | группы значений, узкий обзор и черновик при прогоне |

Диагностический [attempt1](./0321-test-full-run.log) добавлял ещё падение «два блока в одном Worker…»; в attempt2 его нет, зато остаются лишние `event-page`/`global-section-ui` относительно [0314 attempt2](./0314-test-full-run-attempt2.log).

**Вывод:** gate «≤7 согласованных падений на одном `test:full`» по критерию 0314 **не закрыт** (883 pass / 9 fail + 3 лишних сценария к базе).

## Валидатор комплекта

| Запуск | Код | Результат |
| --- | ---: | --- |
| CLI на [0321-acceptance-manifest.json](./0321-acceptance-manifest.json) | **1** | `commands.testFull: число падений в секции 10 ≠ fail 9 в сводке` (учёт cancelled в логе `test:full`) |
| CLI на [0321-acceptance-manifest-bad-substitution.json](./0321-acceptance-manifest-bad-substitution.json) (unit-лог в роли profile) | **1** | `profile: logFile записи не связан с …0321-test-run.log` |
| `./dev/f-logic test` (`acceptance-bundle-verify.test.mjs`) | **0** | входит в 654 unit (см. [0321-test-run.log](./0321-test-run.log)) |

Положительный CLI на полном комплекте **не зелёный** из‑за несогласованности сводки `test:full` и gate по числу падений; негативная подмена лога/записи **отклоняется** как задумано в 0319.

## Готовность к слиянию эпика 0016

| Критерий | Статус |
| --- | --- |
| Один зафиксированный SHA, `captureId`, `recordFile` | **да** (`8bd2ccd`) |
| Зелёные `test`, профиль, стенд | **да** |
| `test:full` выполнен, лог и exit сохранены | **да** (attempt2) |
| ≤7 падений как в 0314 | **нет** |
| CLI `acceptance-bundle: ok` на комплекте | **нет** (см. выше) |

**Итоговая приёмка 0006 остаётся открытой.** Коммит только с этим отчётом и артефактами не меняет код/тесты относительно `8bd2ccde27e5061a882bcef867a0184e2fe1bac5` (`git diff 8bd2ccd..<отчёт>` — только `.cursor/tasks/…/media` и markdown задач).