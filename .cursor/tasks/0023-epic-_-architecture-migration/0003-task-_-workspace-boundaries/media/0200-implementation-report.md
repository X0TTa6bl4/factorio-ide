# 0200 — IMPLEMENTATION: WS-01, WS-02

**TESTS PASS:** `grok-0200-tests-01.md` · `SHA256=3990a2009248d087b33e57a4f4e115b0218a35b2acfb8a536f360b488523801d`

## Изменения

| Файл | Суть |
|---|---|
| `src/modules/workspace/application/index.mjs` | `createWorkspace`: сессия, подписки, публикации, команды, освобождение сессии через порт |
| `dev/runner-test-registry.mjs` | `test/module/workspace.test.mjs` в области `network-panel` |

Утверждённые тесты и фикстуры не менялись.

## Поведение

- Снимок документа хранится в Workspace; `readDocumentState` не вызывает `projectPort.readDocument`.
- `acceptPublication` — единственный путь принятия ревизии в Workspace; дубликат ревизии не дергает порт.
- `deliverPublication` — ответ порта для активной сессии; устаревший `sessionId` отклоняется до порта; снимок Workspace не меняется (принятие через `acceptPublication`).
- Успешные `open` / `import` / `clear` создают новую сессию и вызывают `releaseSession` для предыдущей.
- `runCommand` сверяет `sessionId` до вызова `commandPort.runCommand`.

## Прогоны

```sh
./dev/f-logic test:select --file test/module/workspace.test.mjs \
  --file test/unit/architecture.test.mjs \
  --file test/unit/project/project-identity.test.mjs
```

| Набор | Результат | Журнал |
|---|---|---|
| `workspace.test.mjs` | 5/5 | [workspace-session-green.log](./workspace-session-green.log) |
| Регрессия шага (3 файла) | 16/16 | через `test:select` выше |

## Манифест TESTS (`check`)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0200-workspace-session.md"
```

| Поле | Значение |
|---|---|
| `status` | `mismatch` (ожидаемо) |
| `changed` | только `src/modules/workspace/application/index.mjs` (заглушка → реализация) |
| Тесты/фикстуры | без изменений |

**Стоп** — ревью Grok → `media/grok-0200-implementation-01.md`.