# 0002 test-contours — сводка закрытия (после 0400 IMPLEMENTATION)

**Задача:** новая инфраструктура тестирования (выбор, CLI, изоляция браузера, приёмка discovery).

## Шаги

| Шаг | ID | Статус IMPLEMENTATION |
|---|---|---|
| 0100 selection | RUN-01, RUN-02.01–02.02 | GREEN |
| 0200 cli | RUN-02.03, RUN-03 | GREEN |
| 0300 browser | RUN-04 | GREEN |
| 0400 acceptance | RUN-05 | GREEN (журналы в `0400-implementation-*.log`) |

## Продукт

- `dev/runner-selection.mjs`, `dev/runner-cli.mjs`, `dev/runner-test-registry.mjs`
- `dev/browser-test-profile.mjs`, `dev/runner-browser-env.mjs`
- `dev/runner-acceptance.mjs`
- `dev/commands.mjs` / `./dev/f-logic test:select`
- Legacy preload делегирован из `playwright-test-setup.mjs`

## Регрессия раннера (0400)

`node --test` по четырём файлам RUN: **12/12** — [0400-implementation-combined-green.log](./0400-implementation-combined-green.log).

## Ожидание Grok

Ревью IMPLEMENTATION 0400 → `grok-0400-implementation-01.md`; затем статус задачи 0002 по [0000-test-contours.md](./0000-test-contours.md).