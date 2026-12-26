# 0028/0003/0100 — TESTS попытка 2 (после FAIL №01)

## Основание

Повтор STRICT TESTS по [media/0000/tests/reviews/01.json](../0000/tests/reviews/01.json) и [implementation/reviews/01.json](implementation/reviews/01.json). Исправлены T-CS01, T-CS05, T-CS07, T-CS08, T-CS10 в `test/contract/catalog/search.test.mjs`. Продукт и `src/catalog/index.js` не трогались.

## Исправления по ID

| ID | Изменение |
|---|---|
| T-CS01 | После `catalog-load-failed` — `assertOpenInstanceStable` для base и space-age: profile, version, getById, validateSignal, длина Facts 567/693 |
| T-CS05 | Во втором варианте `prototypeOrder` iron-plate уравнен с copper-plate; ожидание copper, iron, steel сохранено |
| T-CS07 | Отдельный `search({ query: "signal-each" })` с total=0; первый вариант пустого запроса без изменений |
| T-CS08 | В корневом `groups()` — `enemies` с `order=h`; `assertNonemptyGroupBranches` по группам/подгруппам; подгруппа enemies order=a сохранена |
| T-CS10 | `Reflect.set` для labels.ru и `first.items.length` без перехватов; ожидания выдачи/getByKey прежние |

## Context (после `green.json`)

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0028/0003/0100 | `5ea0291a9bc812b1b8136d99793a4e4520adf7ef74bfa19bfcb467ab16f2377a` | — | `b95f69d1bd7a1ee18ff6d0096705ce24048b70011eab5db7f40ac8f8357d9f6f` |
| 0028/0003 | `null` (нет index.js) | `74e0a6919af841891b706a24772ce603b8fa17c95543c369251e55a8e5882279` | `null` |

## Команды (`docker ps --no-trunc` пуст перед каждой)

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/catalog/search.test.mjs --name CS-00
./dev/f-logic --timeout 600 test:select --file test/contract/catalog/search.test.mjs
```

## Исходы

| Прогон | exit | итог |
|---|---:|---|
| CS-00 | 0 | GREEN [implementation/test-controls.log](implementation/test-controls.log) |
| cases | 1 | 1/11 pass; CS-01–CS-10 `ERR_MODULE_NOT_FOUND` [cases-red-02.log](cases-red-02.log) |
| чувствительность | 1 | подмена barrels 2→3, восстановлено [sensitivity-red-02.log](sensitivity-red-02.log) |

`green.json` перезаписан на новую revision (journal sha256 в файле).

Остановка до ревью управляющего. **0200 не начинался.**