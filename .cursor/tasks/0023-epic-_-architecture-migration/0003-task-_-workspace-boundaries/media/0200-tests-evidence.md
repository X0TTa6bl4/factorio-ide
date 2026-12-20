# 0200 — TESTS: WS-01, WS-02 (сессия и подписки)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник:** [0100](./0100-import-boundaries.md) — `grok-0100-implementation-01.md` PASS.

## Объём шага

Критерии **WS-01** (WS-01.01, WS-01.02) и **WS-02** (WS-02.01, WS-02.02). **WS-03…WS-05** относятся к [0300-publication-order.md](./0300-publication-order.md).

## Покрытие ID

[0200-tests-id-map.md](./0200-tests-id-map.md)

## Вход API (зафиксирован тестами, без логики)

- `src/modules/workspace/application/index.mjs` — заглушка `createWorkspace` (бросает до IMPLEMENTATION).
- Подставные порты: `test/fixtures/workspace/ports.mjs`, константы `test/fixtures/workspace/expected.mjs`.

### Публичный контракт `createWorkspace({ projectPort, commandPort })`

| Метод | Назначение |
|---|---|
| `openProject(intent)` | Принятое открытие → новая сессия; `fail: true` без смены сессии |
| `importProject(intent)` / `clearProject()` | Новая сессия после успеха |
| `changeSection(sectionId)` | Тот же `sessionId` |
| `getSessionId()` / `getSectionId()` | Текущая сессия и раздел |
| `subscribe(listener)` | Снимок при подписке; `{ unsubscribe }`; одно уведомление на ревизию |
| `acceptPublication(revision, body)` | Принятие публикации для активной сессии; дубликат ревизии игнорируется |
| `deliverPublication({ sessionId, revision, body })` | Вход с порта; устаревший `sessionId` → `{ accepted: false }` |
| `readDocumentState()` | Без вызовов `projectPort.readDocument` |
| `runCommand(intent)` | `sessionId` сверяется до порта; `failPort` → отказ без смены документа |

Освобождение завершённой сессии — `projectPort.releaseSession(sessionId)` (журнал в фикстуре).

## Реестр 0002 (`network-panel`)

Тест `реестр 0002 — …` требует области `network-panel` для `test/module/workspace.test.mjs`.

На IMPLEMENTATION: добавить путь в `dev/runner-test-registry.mjs` (`NETWORK_PANEL_TESTS`).

## CLI / состав (регрессия шага)

```sh
./dev/f-logic test:select --file test/module/workspace.test.mjs \
  --file test/unit/architecture.test.mjs \
  --file test/unit/project/project-identity.test.mjs --list
```

Список (3 файла, без дублей): `workspace.test.mjs`, `architecture.test.mjs`, `project-identity.test.mjs`.

## RED (ожидаемая причина)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/module/workspace.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | `pass 0`, `fail 5` |
| Причины | реестр: нет `network-panel` для workspace; остальные: `createWorkspace не реализован (этап IMPLEMENTATION 0003/0200)` |
| Журнал | [workspace-session-red.log](./workspace-session-red.log) |

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0200-workspace-session.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/module/workspace.test.mjs \
  --include test/fixtures/workspace \
  --include src/modules/workspace/application/index.mjs
```

`sha256` preview: `3990a2009248d087b33e57a4f4e115b0218a35b2acfb8a536f360b488523801d` (4 файла).

Продуктовый код на IMPLEMENTATION: `createWorkspace` и регистрация раннера — вне замороженных тестов, кроме замены заглушки тем же путём.

## Согласованность

- `test/unit/architecture.test.mjs` и `project-identity` не менялись.
- WS-03…05 не добавлялись (следующий шаг 0300).

**Стоп** — передача на ревью Grok → `media/grok-0200-tests-01.md`.