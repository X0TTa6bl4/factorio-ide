# IMPLEMENTATION 0028/0003/0200 — GREEN (после Q13, ревью TESTS №03)

## Изменения

| Файл | Суть |
|------|------|
| `src/catalog/index.js` | `Catalog.open`, `groups`, `search`; допуск поиска `ordinary && channel` (как Facts / `validateSignal`), без исключения `quality/*` |
| `src/catalog/profile.js` | `byId`, `groupOrder`, `subgroupOrder` в internal |

Контрактные и CC/CP тесты не менялись. `testsRevision` шага 0100: `046105c4f5982c3aeb6633bce7708fe43e4dddd8510ad27b626655af6c31ad75`.

## Прогоны (один контейнер, `docker ps --no-trunc` пуст перед каждым)

| Check | Команда | Итог |
|-------|---------|------|
| cases | `test:select --file test/contract/catalog/search.test.mjs` | exit 0 — **11/11** |
| regression | profile + channels module tests | exit 0 — **20/20** |
| architecture | `test/unit/architecture.test.mjs` | exit 0 — **10/10** |
| registry | RUN-F4 «полный набор без фикстур» | exit 0 — **1/1** |

Журналы: [cases.log](./cases.log), [regression.log](./regression.log), [architecture.log](./architecture.log), [registry.log](./registry.log).

## Доказательства

- [green.json](./green.json) — `revision` и `greenSha256` совпадают с `workflow.py context 0028/0003/0200`
- `revision`: `53b8139bdd3dcc4c0d707410714164f3bc649453804c4853870672f239c73651`
- `greenSha256`: `afb5561a281559ad39122ff35dfc91edfc2d1912357cf7b1a209a6b2c74ceb61`

C1–C3 отмечены в [0200-search.md](../../0200-search.md). Шаг остаётся **in-progress** до ревью implementation; корни 0003/0004 не закрывались.