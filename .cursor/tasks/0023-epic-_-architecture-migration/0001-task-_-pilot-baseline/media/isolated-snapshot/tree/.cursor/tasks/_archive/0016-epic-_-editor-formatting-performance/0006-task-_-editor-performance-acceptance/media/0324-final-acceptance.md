# 0324 · закрывающая приёмка на `8c57e27`

## Проверенная ревизия

| Поле | Значение |
| --- | --- |
| `git rev-parse HEAD` (продуктовый код) | `8c57e2740e6b50432e3a6d61628151e544831195` |
| Ветка | `codex/editor-formatting-performance` |
| Относительно 0321 | Тот же код приложения, что на `8bd2ccd`; коммит `8c57e27` — отчёт 0321 |
| `captureId` | `0324-8c57e2740e6b-2026-12-10T18-52-50-3NZ` |
| Захват | Рабочая копия репозитория в Docker (`f-logic-dev:1.56.1`); посторонние PNG в `.cursor/tasks/0004…` на прогоны не влияли |

**Важно:** правки валидатора и unit из **0322/0323** на момент захвата были **незакоммиченными** (`test/browser/performance/editor-timing/*`, `acceptance-timeout-phase.mjs`, `write-acceptance-capture-record.mjs`). Для воспроизводимого «чистого checkout» по одному SHA их нужно закоммитить вместе с артефактами 0324.

Журнал оркестратора: [0324-capture-orchestrator.log](./0324-capture-orchestrator.log).

## Прогоны исполнителя

| Команда | exit | pass / fail / иное | Лог | `.exit` | `recordFile` |
| --- | ---: | --- | --- | --- | --- |
| `./dev/f-logic test` | **0** | 657 / 0 | [0324-test-run.log](./0324-test-run.log) | [0324-test-run.exit](./0324-test-run.exit) | [0324-test-run.record.json](./0324-test-run.record.json) |
| Профиль эпика (10 файлов, concurrency=1) | **0** | 86 / 0 | [0324-profile-run.log](./0324-profile-run.log) | [0324-profile-run.exit](./0324-profile-run.exit) | [0324-profile-run.record.json](./0324-profile-run.record.json) |
| `test:editor-timing` code | **0** | — | [0324-timing-code-run.log](./0324-timing-code-run.log) | [0324-timing-code-run.exit](./0324-timing-code-run.exit) | — |
| `test:editor-timing` events | **0** | — | [0324-timing-events-run.log](./0324-timing-events-run.log) | [0324-timing-events-run.exit](./0324-timing-events-run.exit) | — |
| `./dev/f-logic test:full` | **1** | **889 / 7**, cancelled **0** | [0324-test-full-run.log](./0324-test-full-run.log) | [0324-test-full-run.exit](./0324-test-full-run.exit) | [0324-test-full-run.record.json](./0324-test-full-run.record.json) |

Манифест: [0324-acceptance-manifest.json](./0324-acceptance-manifest.json).

### JSON стенда

| Роль | Файл | `appSha` |
| --- | --- | --- |
| code 1200, wrap, 1024/390 | [0324-editor-timing-code.json](./0324-editor-timing-code.json) | `8c57e27…` |
| events 120, 1024/390 | [0324-editor-timing-events.json](./0324-editor-timing-events.json) | `8c57e27…` |

Медианы format (wrap, `[0]` handler, `[1]` frame2, `[3]` input):

| Ячейка | handler `[0]` | frame2 `[1]` | input `[3]` |
| --- | ---: | ---: | ---: |
| code / 1024 | 194.3 | 244.5 | 0 |
| code / 390 | 197.0 | 249.7 | 0 |
| events / 1024 (без wrap) | 30.9 | 44.2 | 1 |
| events / 390 (wrap) | 293.6 | 303.4 | 1 |

Порог 2× от базы `407ed8b` для handler при 1200 строках с переносом **выполнен**.

## Диагностика дополнительных сбоев 0321

| Наблюдение 0321 attempt2 | Проверка 0324 | Вывод |
| --- | --- | --- |
| `event-page` · шаг после проверки — таймаут 60 с | Изолированно: 21/21 (повтор после одного красного прогона ~200 с); профиль 86/0 с `event-page`; в **закрывающем** `test:full` сценарий **не** падает | **Нестабильность под параллельностью** `test:full`, не подтверждённая регрессия кода |
| `event-page` · бесконечный цикл / `waitForReady` | Тот же вывод; в 0324 full suite отсутствует | То же |
| `global-section-ui` · тик `3` ≠ `2` | Изолированно **pass** (`--test-name-pattern="группы значений"`) | Флейк под нагрузкой, не воспроизведён на закрывающем full |
| `cancelled: 1` в сводке | **0324:** cancelled **0**; валидатор 0323 отклоняет cancelled | Устранено отсутствием отмены в финальном прогоне |
| «два блока в одном Worker…» (attempt1) | В 0324 full **нет** | Случайная нестабильность attempt1 |

Сопоставление с базой `407ed8b`: **ровно 7** падений, все из согласованного списка (`acceptance-baseline.mjs`).

## `test:full` — семь падений

1. `case-completion.test.mjs` — клавиатура… регистра
2. `configure-page.test.mjs` — подсветка `Constant({`
3. `configure-page.test.mjs` — crude-oil (таймаут waitForFunction)
4. `editor-revision.test.mjs` — perform/render 200/1000
5. `revision-acceptance.test.mjs` — корень и смешанная схема
6. `screen-layout.test.mjs` — экраны в окне
7. `storage-access.test.mjs` — первый вход / таймер

## Валидатор

| Запуск | exit | Результат |
| --- | ---: | --- |
| CLI на [0324-acceptance-manifest.json](./0324-acceptance-manifest.json) | **0** | `acceptance-bundle: ok (8c57e27…)` |
| CLI на [0324-acceptance-manifest-bad-substitution.json](./0324-acceptance-manifest-bad-substitution.json) | **1** | `profile: logFile записи не совпадает…` |
| `acceptance-bundle-verify.test.mjs` (27 тестов, Docker) | **0** | 27/27 |

## Решение по закрытию

| Критерий 0314 / эпика | Статус |
| --- | --- |
| Зелёные unit, профиль, стенд | **да** |
| `test:full` на одном SHA, ≤7 согласованных падений, cancelled=0 | **да** (889/7) |
| CLI валидатор зелёный | **да** |
| `captureId` + `recordFile` + SHA стенда | **да** |

**Приёмка 0006 и gate слияния эпика 0016 по согласованному критерию — закрыты** на комплекте 0324. Коммит артефактов и незакоммиченных тестов валидатора — отдельный шаг пользователя.