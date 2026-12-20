# 0300 — TESTS: WS-03, WS-04, WS-05 (публикации и порядок)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0200](./0200-workspace-session.md) — `grok-0200-implementation-01.md` PASS.

## Объём шага

Критерии **WS-03** (WS-03.01, WS-03.02), **WS-04** (WS-04.01, WS-04.02), **WS-05** (WS-05.01, WS-05.02). WS-01…02 не переписывались.

## Покрытие ID

[0300-tests-id-map.md](./0300-tests-id-map.md)

## Вход API (зафиксирован тестами)

- `src/modules/workspace/application/index.mjs` — WS-01/02 реализованы; методы 0300 бросают `публикации Workspace не реализованы (этап IMPLEMENTATION 0003/0300)`.
- Фикстуры: `test/fixtures/workspace/ports.mjs` (`publication: true` → `publication-ports.mjs`), `publication-expected.mjs`, прежние `expected.mjs`.

### Расширение `createWorkspace({ …, runPort, analysisPort, networkPort })`

| Группа | Методы (кратко) |
|---|---|
| Прогон | `establishRun`, `acceptRunPublication`, `deliverRunPublication`, `readRunState`, `getRunJournal`, `markDocumentEdited`, `startNewRun`, `discardCurrentRun` |
| Анализ | `acceptAnalysisPublication`, `tryAnalysisPublication`, `readConfirmedAnalysis`, `reportAnalysisPortError`, `readAnalysisError`, `getAnalysisJournal` |
| Сети | `acceptNetworkSnapshot`, `acceptNetworkPatch`, `deliverNetworkSnapshot`, `deliverNetworkPatch`, `deliverConfirmedNetworkSnapshot`, `subscribeToNetworks`, `subscribeWindow`, `getLifecycleJournal` |

Подставные порты журналируют вызовы и проверяют совместимость анализа в фикстуре; workspace должен маршрутизировать без подмены принятых данных.

## Реестр 0002

Без изменений: `workspace.test.mjs` уже в `network-panel` (0200). Отдельная регистрация для 0300 не требуется.

## CLI / состав (регрессия шага)

```sh
./dev/f-logic test:select --file test/module/workspace.test.mjs \
  --file test/unit/architecture.test.mjs \
  --file test/unit/project/project-identity.test.mjs \
  --file test/unit/editor/editor-entry.test.mjs --list
```

Список (4 файла): `workspace.test.mjs`, `architecture.test.mjs`, `editor-entry.test.mjs`, `project-identity.test.mjs`.

## RED (ожидаемая причина)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/module/workspace.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | `pass 5`, `fail 6` |
| Зелёные | реестр, WS-01.01, WS-01.02, WS-02.01, WS-02.02 |
| Красные | WS-03.01…WS-05.02 — `публикации Workspace не реализованы (этап IMPLEMENTATION 0003/0300)` |
| Журнал | [workspace-publication-red.log](./workspace-publication-red.log) |

Образ: `f-logic-dev:1.56.1`.

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0300-publication-order.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/workspace.test.mjs \
  --include test/fixtures/workspace \
  --include src/modules/workspace/application/index.mjs
```

`sha256` preview: `045dea79c541d694450ec9e29a50f9ce58205ea51be53e8c0a457d31550e7a5a` (6 файлов).  
Снимок: [0300-tests-manifest.json](./0300-tests-manifest.json).

На IMPLEMENTATION: реализовать методы 0300 в `index.mjs` без изменения утверждений тестов.

## Согласованность

- `architecture`, `project-identity`, `editor-entry` в этом шаге не менялись.
- WS-01…02 в `workspace.test.mjs` — те же сценарии, что после 0200 IMPLEMENTATION.

**Стоп** — передача на ревью Grok → `media/grok-0300-tests-01.md`.