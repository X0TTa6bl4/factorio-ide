# 0300 — TESTS: изоляция браузерных профилей (RUN-04)

**Этап:** TESTS (остановка до IMPLEMENTATION и ревью Grok).  
**Предшественник 0200:** `dev/runner-cli.mjs` GREEN.

## Покрытие ID

| ID | Файл / имя теста | Утверждение (кратко) |
|---|---|---|
| RUN-04.01 | `test/integration/runner-browser.test.mjs` — `RUN-04.01 — fast и ключ storage…` | fast+ключ только в первом; второй без чужого ключа/fast; Worker+ответ; debounce 1000; штатный URL; порт 0 |
| RUN-04.02 | тот же — `RUN-04.02 — прерывание после запуска браузера…` | после сбоя нет утечек; storage чист; артефакты раздельны |

Карта: [tests-id-map.md](./tests-id-map.md).

## Вход API (зафиксирован тестами)

- `dev/runner-browser-env.mjs` — заглушки `runBrowserIsolationSuite`, `runBrowserAbortIsolationSuite`.
- Константы: `test/fixtures/runner-browser/constants.mjs`.

**Не менялись на TESTS:** `test/browser/playwright-test-setup.mjs`, `test/browser/fast-analysis-hooks.mjs` (preload до IMPLEMENTATION).

## RED

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 test/integration/runner-browser.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | `pass 0`, `fail 2` |
| Причина | `runBrowserIsolationSuite` / `runBrowserAbortIsolationSuite не реализован` |
| Журнал | [0300-tests-red.log](./0300-tests-red.log) |

Вложенный Docker и полный проект не запускаются; Playwright вызывается только из будущей реализации `runner-browser-env`.

## Манифест (preview)

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0002-task-_-test-contours/0300-browser-isolation.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/runner-browser.test.mjs \
  --include test/fixtures/runner-browser
```

`sha256` preview: `8cd7b5c188b38d61a39ccda31d6747e6114200b59e960997979afe7dd1adb34d`

Продукт к IMPLEMENTATION: `dev/runner-browser-env.mjs`, профили в раннере/preload — вне манифеста TESTS.

**Стоп** — ревью Grok → `media/grok-0300-tests-01.md`.