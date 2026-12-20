# 0300 — IMPLEMENTATION: WS-03, WS-04, WS-05

**TESTS PASS:** `grok-0300-tests-01.md` · `SHA256=045dea79c541d694450ec9e29a50f9ce58205ea51be53e8c0a457d31550e7a5a`

## Изменения

| Файл | Суть |
|---|---|
| `src/modules/workspace/application/index.mjs` | Публикации прогона, анализа и сетей; журнал жизненного цикла сессии; подписки `subscribeToNetworks` / `subscribeWindow` |

Утверждённые тесты и фикстуры не менялись.

## Поведение (WS-03…05)

- **Прогон:** `establishRun` / `acceptRunPublication` через `runPort`; журнал принятий в Workspace; отказ устаревшего порядка и `deliverRunPublication` после `markDocumentEdited`; `startNewRun` + `discardCurrentRun` без старых измерений.
- **Анализ:** принятие через порт; `tryAnalysisPublication` сверяет поля графа/запроса с подтверждённым снимком; ошибка порта и повторное принятие индекса при том же `graphKey`.
- **Сети:** принятие только для активной сессии; доставки с устаревшим `sessionId` не уведомляют подписчиков; `deliverConfirmedNetworkSnapshot` дедуплирует версию для окна; сброс сессии в `releaseIfNeeded` с журналом отмен.

WS-01/02 без изменения семантики (снимок документа, подписки, команды, `deliverPublication`).

## Прогоны

```sh
./dev/f-logic test:select --file test/module/workspace.test.mjs \
  --file test/unit/architecture.test.mjs \
  --file test/unit/project/project-identity.test.mjs \
  --file test/unit/editor/editor-entry.test.mjs
```

| Набор | Результат | Журнал |
|---|---|---|
| `workspace.test.mjs` | 11/11 | [workspace-publication-green.log](./workspace-publication-green.log) |
| Регрессия шага (4 файла) | 25/25 | [0300-regression-green.log](./0300-regression-green.log) |

Образ: `f-logic-dev:1.56.1`.

## Манифест TESTS (`check`)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0300-publication-order.md"
```

| Поле | Значение |
|---|---|
| `status` | `mismatch` (ожидаемо) |
| `changed` | только `src/modules/workspace/application/index.mjs` (заглушки → реализация) |
| Тесты/фикстуры | без изменений |

**Стоп** — ревью Grok → `media/grok-0300-implementation-01.md`.