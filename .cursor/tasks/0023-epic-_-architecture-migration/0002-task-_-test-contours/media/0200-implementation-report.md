# 0200 — IMPLEMENTATION: CLI test:select

**Этап:** IMPLEMENTATION (остановка до ревью Grok).  
**TESTS PASS:** `grok-0200-tests-01.md`, манифест `f9d7b5706f4db3a8be339b8e684d2d3c6d0ce34b1838b1b2d69817c60dff109b`.

## Изменения

| Путь | Суть |
|---|---|
| `dev/runner-cli.mjs` | Парсинг флагов, реестр, `selectRunnerTests`, `--list` / JSON, запуск node:test |
| `dev/runner-test-registry.mjs` | Сканирование `test/**` для реестра по умолчанию |
| `dev/commands.mjs` | Команда `test:select` → `runRunnerCli` |
| `dev/f-logic` | `test:select` → `commands.mjs test:select`; `test <пути>` по-прежнему `test-select.mjs` |

Утверждённые тесты не менялись. `test` / `test:full` без фильтров — как прежде.

## Результаты по ID

| ID | Исход |
|---|---|
| RUN-02.03 | GREEN |
| RUN-03.01 | GREEN |
| RUN-03.02 | GREEN |

Комбинированный прогон (0200 + регрессия 0100): **8 pass / 0 fail** — [0200-implementation-green.log](./0200-implementation-green.log).

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 \
  test/integration/runner-cli.test.mjs test/unit/runner-selection.test.mjs
```

## Манифест

`python3 -B .cursor/scripts/test_manifest.py check --task …/0200-cli.md` → `status: ok`, `sha256` совпадает.

**Стоп** — ревью Grok → `media/grok-0200-implementation-01.md`.