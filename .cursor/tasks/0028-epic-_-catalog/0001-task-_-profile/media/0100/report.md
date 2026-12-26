# 0028/0001/0100 — отчёт (попытка 3, Composer)

## Context

| ID | revision | testsRevision | greenSha256 |
|---|---|---|---|
| 0028/0001/0100 | `98650dad7804e3f9ce3d6804b11b1b83fba94ebb52a340e5c3a1ef43a6ef5ba5` | null | `77486561438b73347b94c80f740c99d31ea243bb0b7b51b5f3166cc05ff252eb` |
| 0028/0001 | null | `48acdeb465f88338f3b6369c6e3572ae9f453d36355e2ff1ee4ee300d530ac06` | null |

## Попытка 3 — правки по ревью №02

| ID | Изменение |
|---|---|
| **T-CP08** | В CP-08 меняется только `status=unresolved`; исходный `text` плиты сохранён (не `item/iron-plate`). Ожидания: Iron plate/en, затем item/iron-plate/id; результат не должен совпадать с текстом заглушки unresolved. |
| **T-CA** | CA-02 node:fs — `edge.from` + `edge.to` + `rule`; CA-03 — `from`/`to` для литерального `import()` и missing-module; CA-04 — у каждой из 6 проб свой `rule` и пара `edge.from`/`edge.to`. |

Закрытые с попытки 2 (не тронуты): T-CP02, T-CP03, T-CP06, T-CP09, T-REFUSAL, T-SENS.

## Изменённые файлы

- `test/module/catalog/profile.test.mjs` — CP-08
- `test/unit/architecture.test.mjs` — CA-02, CA-03, CA-04
- `media/0100/implementation/hash-log.mjs`, `green.json`, журналы, этот отчёт

## GREEN test-controls

- [implementation/green.json](implementation/green.json)
- [implementation/test-controls.log](implementation/test-controls.log)
- sha256 журнала в green.json: `c0b3826b2800b5e8a272c5edf1dd316179ce6f335d614f750ed9570f8931489e`

## Прогоны Docker

Перед каждым: `docker ps --no-trunc` (пусто). Полные журналы — только вывод раннера.

| Проверка | exit | tests | pass | fail | Журнал |
|---|---:|---:|---:|---:|---|
| CP-00 / test-controls | 0 | 1 | 1 | 0 | [implementation/test-controls.log](implementation/test-controls.log) |
| cases | 1 | 11 | 1 | 10 | [cases-full.log](cases-full.log) |
| architecture | 1 | 10 | 6 | 4 | [architecture-full.log](architecture-full.log) |
| RUN-F4 | 1 | 1 | 0 | 1 | [registry-full.log](registry-full.log) |

**cases:** CP-00 pass; CP-01…10 — `ERR_MODULE_NOT_FOUND` `src/catalog/profile.js` (до 0200).

**architecture:** NOT_APPLICABLE, ARC, TC pass; **CA-01…CA-04 fail** на заглушке V2 / нет `src` (ожидаемый RED до 0300, без ложного PASS).

**registry:** RUN-F4 fail из‑за вложенного architecture.

## Чувствительность

[sensitivity-red.log](sensitivity-red.log) (попытка 2).