# 0028/0002/0200 — IMPLEMENTATION попытка 2 (Q09 / I-EXPECT, Composer)

## Исправление

`src/catalog/channels.js` — убран пропуск ключа `expect` в `validateChannelShape`. Любое поле вне `type` / `name` / `quality` → `invalid-input` без `value`.

Принятые тесты не менялись. testsRevision корня: `965f523ca598145479803dd7ef34a2fc4579d948bafe3851c3a80bf8ca0be0ce` (TESTS PASS №03).

## Архив попытки 1

- [cases-01.log](cases-01.log), [regression-01.log](regression-01.log), [architecture-01.log](architecture-01.log), [registry-01.log](registry-01.log)
- журналы *-01.log; попытка 1 — `implementation/reviews/01.json`, greenSha256 `71d3f30a…`

## Context (после green.json)

| revision | greenSha256 |
|---|---|
| `80976486aa915ac8c4e4b4a5bed2ad530498a3a91893c2b05357842340ff0c7a` | `af534e0a4c570f9364e6f4f7a5856fbf9fbb12beb4fd168d455f5ba0c5868182` |

## Команды (`docker ps --no-trunc` пуст перед каждой)

```sh
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## GREEN

| check | exit | счёт | журнал |
|---|---:|---|---|
| cases | 0 | 9/9 | [implementation/cases.log](implementation/cases.log) |
| regression | 0 | 11/11 | [implementation/regression.log](implementation/regression.log) |
| architecture | 0 | 10/10 | [implementation/architecture.log](implementation/architecture.log) |
| registry | 0 | 1/1 RUN-F4 | [implementation/registry.log](implementation/registry.log) |

CC-03: `extra:true` и `expect:"ok"` → `invalid-input`; чистый Channel — успех.

## Артефакты

- [implementation/green.json](implementation/green.json)

C1–C3 в `0200-channels.md` остаются [x]; шаг не закрывался. Остановка до ревью управляющего.