# 0028/0002/0100 — TESTS попытка 3 (Q09, Composer)

## Основание

Повторный допуск по [Q09](../../../0041-epic-_-acceptance/0000-acceptance.md): Channel закрыт (`type`, `name`, `quality`); любое лишнее поле, включая `expect`, → `invalid-input`. Правки только в тестах; `src/catalog/channels.js` и `src/catalog/profile.js` в этой сессии не редактировались.

## Изменения

- `test/module/catalog/channels.test.mjs` — CC-03 (+`expect:"ok"`), CC-04/CC-05 пары `[channel, expected]`, CC-08 `Reflect.set`.

## Context (после `green.json`)

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0028/0002/0100 | `a7b6d55b3e16287205a7a7fead99ef3145a05933061728d32efb3fb5e0fbc2b7` | null | `dea435a41d7c1cd112957faf97255f9ead683f0ddff3a4f30c5b742e848eb9ab` |
| 0028/0002 | `3952c00a5eeb88ad74253712bcf342d2a2d8912155d2d57b8e35791f75935934` | `965f523ca598145479803dd7ef34a2fc4579d948bafe3851c3a80bf8ca0be0ce` | null |

## Команды (`docker ps --no-trunc` пуст перед каждой)

```sh
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-00
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-03
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-04
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-05
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs
```

## Исходы по ID

| ID | exit | исход | примечание |
|---|---:|---|---|
| CC-00 | 0 | GREEN (test-controls) | [implementation/test-controls.log](implementation/test-controls.log) |
| CC-03 | 1 | RED | `expect:"ok"` — продукт возвращает `ok: true` (ожидали `invalid-input`) [cc03-red-03.log](cc03-red-03.log) |
| CC-04 | 0 | GREEN | чистый Channel |
| CC-05 | 0 | GREEN | чистый Channel |
| CC-01,02,06–08 | — | pass | в полном прогоне |
| **cases** | 1 | 9 / 8 pass / 1 fail | только CC-03 [cases-red-03.log](cases-red-03.log) |

## Чувствительность

Подмена `gameName` плиты → `iron-plates`, CC-00 exit 1; восстановлено. [sensitivity-red-03.log](sensitivity-red-03.log). Старые `sensitivity-red.log`, `cases-red.log` не изменялись.

## GREEN test-controls

- [implementation/green.json](implementation/green.json) — sha256 журнала `0ab36a36892fcf3ba6fed97aada96ff90eb64d333dc17ab4cb2e0a5c8ee4abbd`

Корень TESTS: [../0000/cases-red-03.log](../0000/cases-red-03.log).

Остановка до ревью управляющего. **0200 не начинался.**