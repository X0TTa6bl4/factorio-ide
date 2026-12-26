# 0028/0001/0300 — IMPLEMENTATION (попытка 4)

## Context

| ID | revision | greenSha256 |
|---|---|---|
| 0028/0001/0300 | `ddef6be6a97e34967647e3157b997778cbe5abfe50097a7fc006d19a234e9c85` | `17bc53d645ab0c973f5931b66553e8059e501c81703b61a5c488cc7b776a1ec4` |

После записи `green.json` свежий `context` подтвердил ту же revision. Повторная запись не потребовалась.

## Продукт

`dev/architecture-import-boundaries.mjs` `parseSpecifiers` разбирает `export * as ns from` наравне с `export * from` и `export { } from`. Ребро namespace-реэкспорта попадает в `auditLibraryEdge` и `findCycle`.

`src/catalog/profile.js` не менялся. Принятые тесты не менялись. TC-07, NOT_APPLICABLE, pilot, sample и CA-01–CA-04 сохранены.

## I-REEXPORT

До правки три пробы давали ложный PASS: [implementation/i-reexport-before.log](implementation/i-reexport-before.log).

После правки, [implementation/i-reexport-after.log](implementation/i-reexport-after.log):

| проба | факт |
|---|---|
| overlay `src/catalog/local.js` = `export * as engine from "../engine/index.js"` | FAIL, ребро `src/catalog/local.js` → `src/engine/index.js` |
| overlay `export * as missing from "./missing-module.js"` | FAIL, ребро `src/catalog/local.js` → `src/catalog/missing-module.js` |
| взаимный `export * as` между `src/catalog/index.js` и `src/catalog/local.js` | FAIL, замкнутый цикл `src/catalog/index.js` → `src/catalog/local.js` → `src/catalog/index.js` |

Контроли `export * from`, `export { } from`, обычный `import`, литеральный `import()`, цикл `export * from`, чистое дерево, реальное репо, NOT_APPLICABLE и pilot сохранились.

## GREEN

| check | exit | pass / tests | журнал |
|---|---:|---|---|
| cases | 0 | 11/11 | [cases-full.log](cases-full.log), [implementation/cases.log](implementation/cases.log) |
| architecture | 0 | 10/10 | [architecture-full.log](architecture-full.log), [implementation/architecture.log](implementation/architecture.log) |
| registry | 0 | 1/1 (RUN-F4) | [registry-full.log](registry-full.log), [implementation/registry.log](implementation/registry.log) |

```sh
docker ps --no-trunc
./dev/f-logic --timeout 180 test:select --file test/module/catalog/profile.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

[implementation/green.json](implementation/green.json) — три checks, revision совпадает с context.

## Критерии

- [x] C4 — CA-01…CA-04, архитектурные TC/ARC, CP-00…CP-10, RUN-F4 (состав реестра ↔ EXPECTED_CLEANED_SUITE, включая профиль).
