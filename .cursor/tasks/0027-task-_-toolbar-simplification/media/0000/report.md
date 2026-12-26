# 0027 — материалы итоговой приёмки корня

Эпик: упрощение пульта симуляции. Дочерние шаги закрыты: [0027/0100](../../0100-tests.md) (TESTS), [0027/0200](../../0200-toolbar.md) (IMPLEMENTATION). Критерии корня в этом отчёте **не отмечаются** — их закроет управляющий после ревью.

## Версии context (свежий прогон материалов)

| Объект | revision / идентификатор |
|---|---|
| **0027** (корень) | `39b166f4730b38a8b25f09b3f76b9d58d8397e39200b4afe2ea65515d2bc4fdc` |
| testsRevision | `b4be112b11ceb03132ccafbeed5de09db045d708a11b69b74b51526e904b64f6` |
| **0027/0100** | `0bd6b7a1f78077f749cce76e982f348003b71e642230d2f5fabf7c10b3ecbdd5` |
| greenSha256 0100 (TESTS) | `552c2f0f528c323fa09b2a47870e9bc6b88329cb358ea6efbbf345669e621f59` |
| **0027/0200** | `eb16efd3b22fa7c011384e778243ea90dccc275aae2d24bdc10095314b62f91e` |
| greenSha256 0200 | `a7489fb01de93cdd26f60fd60bd2985b0385a5bb04619237350e27ac629a7c3d` |
| greenSha256 0027 (корень) | `5bb115db0ecb374cdf9e2d1a575399e2456d71b260cc30e39abe9f48bd24faa4` |

Образ проверки UI: `f-logic-ui-check:1.56.1`.

## Принятые этапы (ссылки на ревью)

| Этап | Ревью | Вердикт |
|---|---|---|
| STRICT TESTS | [tests/reviews/05.json](./tests/reviews/05.json) — **TESTS PASS №05** | PASS |
| STANDARD IMPLEMENTATION 0200 | [../0200/implementation/reviews/01.json](../0200/implementation/reviews/01.json) — **0200 PASS №01** | PASS |

Дополнительно: GREEN TESTS — [../0100/implementation/green.json](../0100/implementation/green.json); GREEN 0200 — [../0200/implementation/green.json](../0200/implementation/green.json).

## Итоговый GREEN корня (checks)

Входы `files` и `tests` корня **не менялись** после журналов прогона 0200 (`toolbar-03` / `compact-03` / `catalog-03`); повторный Docker-прогон не выполнялся. Журналы скопированы из [../0200/implementation/](../0200/implementation/) в [implementation/](./implementation/).

| check | exit | результат | журнал | sha256 журнала |
|---|---:|---|---|---|
| toolbar | 0 | 14/14 (PASS TB-01–14) | [implementation/toolbar-03.log](./implementation/toolbar-03.log) | `1515d3f4e0fad4cad420748b7ed0bfd821a84f6bce0403b201255b703f72218f` |
| compact | 0 | 42/42 | [implementation/compact-03.log](./implementation/compact-03.log) | `18d8e58c26ebf87eab55a68419786fce736311e3453edff0353ccea0c132d06b` |
| catalog | 0 | 41/41 | [implementation/catalog-03.log](./implementation/catalog-03.log) | `1e139eea637f17c1b1a00f7c727518b33d0edbad02970a16dac089d49ff27f7b` |

Сводка: [implementation/green.json](./implementation/green.json).

Команды (как на 0200):

```text
docker run --rm --ipc=host -v "$PWD:/workspace:ro" f-logic-ui-check:1.56.1 \
  timeout --verbose --kill-after=10s 300s node ui/tests/simulation-toolbar.mjs
docker run --rm --ipc=host -v "$PWD:/workspace:ro" f-logic-ui-check:1.56.1 \
  timeout --verbose --kill-after=10s 300s node ui/tests/compact.mjs
docker run --rm --ipc=host -v "$PWD:/workspace:ro" f-logic-ui-check:1.56.1 \
  timeout --verbose --kill-after=10s 300s node ui/tests/check.mjs
```

## Отчёт дочернего шага

Детали реализации пульта: [../0200/report.md](../0200/report.md).