# 0400 — TESTS: полнота discovery и охрана (RUN-05)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественники 0100–0300:** GREEN.

## Покрытие ID

| ID | Файл / имя теста | Утверждение (кратко) |
|---|---|---|
| RUN-05.01 | `test/integration/runner-acceptance.test.mjs` — `RUN-05.01 — сверить реестр 0001…` | legacy + --list + журналы; новые RUN-файлы отдельно; профили; контроли skip/дубль; снимок 0001 на месте |
| RUN-05.02 | тот же — `RUN-05.02 — c8, структура UI…` | c8/UI/media-снимок; `nestedFullSuiteInvoked === false`; ссылки на `check-coverage` и `ui/tests/check` |

Карта: [tests-id-map.md](./tests-id-map.md).

## Вход API (зафиксирован тестами)

- `dev/runner-acceptance.mjs` — заглушки `auditRunnerDiscovery`, `auditRunnerGuards`.
- Фикстуры: `test/fixtures/runner-acceptance/` (мини discovery + охрана, контроли через `discovery-alignment.mjs` из 0001).
- Сверка с 0001: `discovery-registry-isolated-snapshot.json`, `discovery-executable.json` (пути в `constants.mjs`).

## Методика наборов (без test:full на TESTS)

[0400-tests-methodology.md](./0400-tests-methodology.md) — быстрый `./dev/f-logic test`, целевой `test:select` (4 файла), полный только на IMPLEMENTATION.

Verify-скрипты (GREEN на фикстурах):

```sh
node .cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/media/verify-runner-acceptance-discovery-control.mjs
node .cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/media/verify-runner-acceptance-guard-control.mjs
```

Артефакты: [verify-runner-acceptance-discovery-control.json](./verify-runner-acceptance-discovery-control.json), [verify-runner-acceptance-guard-control.json](./verify-runner-acceptance-guard-control.json).

## RED

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 \
  test/unit/runner-selection.test.mjs \
  test/integration/runner-cli.test.mjs \
  test/integration/runner-browser.test.mjs \
  test/integration/runner-acceptance.test.mjs
```

| Поле | Значение |
|---|---|
| Новые ID | `pass 0`, `fail 2` (RUN-05.01, RUN-05.02) |
| Причина | `auditRunnerDiscovery` / `auditRunnerGuards не реализован` |
| Регрессия 0100–0300 | 10/10 GREEN в том же прогоне |
| Журнал | [0400-tests-red.log](./0400-tests-red.log) |

Вложенный `test:full` и Docker внутри тестов нет.

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/0400-runner-acceptance.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/runner-acceptance.test.mjs \
  --include test/fixtures/runner-acceptance
```

`sha256` preview: `d4d71455269deb13151dc625472418815d034260ca6af38a9131411573c1377d` (6 файлов).

Продукт к IMPLEMENTATION: `dev/runner-acceptance.mjs`, сверка с реальными журналами `test` / `test:full` / `test:select` — вне манифеста TESTS.

**Стоп** — ревью Grok → `media/grok-0400-tests-01.md`.