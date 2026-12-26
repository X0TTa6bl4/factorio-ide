# 0028/0001 — IMPLEMENTATION корня

Итоговый GREEN корня после закрытия шагов 0100, 0200 и 0300. Продукт, политика и принятые тесты в этом прогоне не менялись.

## Context

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0028/0001 | `8eb5480b441c77e5eac7b52daecdd20060689c736343550a11359752937694ad` | `48acdeb465f88338f3b6369c6e3572ae9f453d36355e2ff1ee4ee300d530ac06` | `fe682d9bd996c8b6472bf10e099e0801af0ee3c482de39779b7f0dae3f849b3b` |

После записи `green.json` свежий `context` подтвердил ту же revision. SHA-256 `implementation/green.json` совпал с `greenSha256`.

## GREEN

| check | exit | pass / tests | журнал |
|---|---:|---|---|
| cases | 0 | 11/11 | [cases-full.log](cases-full.log), [implementation/cases.log](implementation/cases.log) |
| architecture | 0 | 10/10 | [architecture-full.log](architecture-full.log), [implementation/architecture.log](implementation/architecture.log) |
| registry | 0 | 1/1 (RUN-F4) | [registry-full.log](registry-full.log), [implementation/registry.log](implementation/registry.log) |

Перед каждым запуском `docker ps --no-trunc` был пуст.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/catalog/profile.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

Состав cases: CP-00–CP-10. Состав architecture: NOT_APPLICABLE, ARC-01.02, TC-07–TC-09, ARC-01.03, CA-01–CA-04. RUN-F4: вложенные 12 pass, включая профиль в независимом составе.

[implementation/green.json](implementation/green.json) — три checks, revision совпадает с context.

## Критерии

- [x] C1 — CP-01–CP-03
- [x] C2 — CP-04–CP-06
- [x] C3 — CP-07–CP-10
- [x] C4 — CA-01–CA-04 и RUN-F4
