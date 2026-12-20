# 0200 — TESTS: CLI выбора (RUN-02.03, RUN-03)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник 0100:** `dev/runner-selection.mjs` GREEN; манифест `06973213…`.

## Покрытие ID

| ID | Файл / имя теста | Утверждение (кратко) |
|---|---|---|
| RUN-02.03 | `test/integration/runner-cli.test.mjs` — `RUN-02.03 — неизвестный уровень…` | 4 ошибочных входа → код ≠ 0, точный `stderr`, нет прогона всего проекта |
| RUN-03.01 | тот же — `RUN-03.01 — диспетчер…` | PASS+FAIL → ненулевой код и оба маркера; только PASS → 0 |
| RUN-03.02 | тот же — `RUN-03.02 — shell и JS…` | `--list --list-format json` через `runRunnerCli` и spawn совпадают с `selectRunnerTests` и профилями |

Карта: [tests-id-map.md](./tests-id-map.md).

## Вход API (зафиксирован тестами)

- `dev/runner-cli.mjs` — заглушка `runRunnerCli` (+ CLI `main` с кодом 2).
- Флаги: `--test-registry`, `--level`, `--area`, `--file`, `--list`, `--list-format json`.
- Изолированные фикстуры: `test/fixtures/runner-cli/`.

## Shell / диспетчер

- `./dev/f-logic test:select` по-прежнему вызывает `dev/test-select.mjs` (только `--file` / `--name` / `--list`).
- `dev/commands.mjs` **не** имеет `test:select` с реестром (`--level`, `--area`, `--changed`) — подключение на IMPLEMENTATION 0200.
- Тесты вызывают `node dev/runner-cli.mjs` напрямую; обёртка `./dev/f-logic` для реестра на TESTS **не проверяется** (отдельно на GREEN).

## RED (ожидаемая причина)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 \
  test/integration/runner-cli.test.mjs test/unit/runner-selection.test.mjs
```

| Поле | Значение |
|---|---|
| Новые ID | `pass 0`, `fail 3` (RUN-02.03…RUN-03.02) |
| Причина | `runRunnerCli не реализован`; RUN-02.03 / RUN-03.01 — нет ожидаемых диагнозов и прогона маркеров |
| Регрессия 0100 | `runner-selection` 5/5 GREEN в том же прогоне |
| Журнал | [0200-tests-red.log](./0200-tests-red.log) |

## Манифест (preview для управляющего)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/0200-cli.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/runner-cli.test.mjs \
  --include test/fixtures/runner-cli
```

`sha256` preview: `f9d7b5706f4db3a8be339b8e684d2d3c6d0ce34b1838b1b2d69817c60dff109b` (5 файлов).

Продукт к IMPLEMENTATION: `dev/runner-cli.mjs`, проводка в `dev/commands.mjs` / `./dev/f-logic` — вне манифеста TESTS.

## Согласованность

- `test/unit/runner-selection.test.mjs` не изменялся; `selectRunnerTests` — эталон предвыборки для RUN-03.02.
- `test/unit/test-select.test.mjs` — другой контур (прямые пути файлов).

**Стоп** — ревью Grok → `media/grok-0200-tests-01.md`.