# 0100 — TESTS: RUN-01 / RUN-02 (отбор по реестру)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Снимок предшественника:** `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514` ([0001](../0001-task-_-pilot-baseline/0000-pilot-baseline.md), discovery/crosswalk/protocol в `0001/.../media/`).

## Покрытие ID

| ID | Файл / имя теста | Утверждение (кратко) |
|---|---|---|
| RUN-01.01 | `test/unit/runner-selection.test.mjs` — `RUN-01.01 — Unit U, Module M…` | `{U}`, `{U,M}` по уровням; быстрый набор `{U,M}` без браузерного `C` |
| RUN-01.02 | тот же — `RUN-01.02 — вторая область…` | Пересечение `module`×`runner-beta`; объединение `--file` без дублей; `list` без запуска |
| RUN-01.03 | тот же — `RUN-01.03 — полный набор…` | Полный `{U,M,C,S}` без `P`; дубликат пути; незарегистрированный файл на диске |
| RUN-02.01 | тот же — `RUN-02.01 — --changed…` | `--changed` производителя и `shared.mjs` → производитель, контракт, оба потребителя, без `stranger` |
| RUN-02.02 | тот же — `RUN-02.02 — --changed absent.js…` | Неизвестный путь → `reason`, полный детерминированный список, без запуска |

Карта: [tests-id-map.md](./tests-id-map.md).

## Вход API (зафиксирован тестами, без логики)

- `dev/runner-selection.mjs` — только заглушки: `createRunnerRegistry`, `validateRunnerRegistry`, `selectRunnerTests` (бросают до IMPLEMENTATION).
- Фикстуры реестра: `test/fixtures/runner-selection/registry-fixtures.mjs` и минимальные `*.test.mjs` / `src/fixtures/runner-selection/*.mjs` для путей в карте зависимостей.

## CLI / диспетчер

- `dev/commands.mjs` по-прежнему: `test`, `test:browser`, `test:full` — **нет** `--level`, `--area`, `--changed` у раннера реестра (шаг 0200).
- `./dev/f-logic test:select` существует для `--file` / `--name` / `--list` ([`dev/test-select.mjs`](../../../../dev/test-select.mjs)); проверки RUN-01/02 обращаются к `dev/runner-selection.mjs` напрямую, без Docker внутри тестов и без полного прогона проекта.

## RED (ожидаемая причина)

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/unit/runner-selection.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | `pass 0`, `fail 5` |
| Причина | `createRunnerRegistry не реализован (этап IMPLEMENTATION 0100)` на всех пяти тестах |
| Журнал | [runner-selection-red.log](./runner-selection-red.log) |
| Docker перед запуском | посторонние тестовые контейнеры f-logic отсутствовали (`docker ps`) |

## Манифест (preview для управляющего)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/0100-selection.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/unit/runner-selection.test.mjs \
  --include test/fixtures/runner-selection
```

`sha256` preview: `06973213f460142e6ee02e29ccfdd4bf8ffe2d9cc6ea9e4a54451a486b3596dc` (4 файла в составе).

Продуктовый код к реализации на IMPLEMENTATION: `dev/runner-selection.mjs` (и последующее подключение в `dev/commands.mjs` на шаге 0200) — **вне** утверждённого манифеста TESTS.

## Согласованность

- Существующий `test/unit/test-select.test.mjs` проверяет другой контур (фильтр файлов/имён CLI); пересечения входов и противоречий ожиданий нет.
- Прежний вход `./dev/f-logic test` без аргументов не затрагивается.

**Стоп** — передача на ревью Grok → `media/grok-0100-tests-01.md` (создаёт Grok).