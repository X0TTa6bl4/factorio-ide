# IMPLEMENTATION корня 0028/0003 — GREEN

Шаги 0100 и 0200 закрыты; продукт и принятые тесты не менялись.

`testsRevision`: `046105c4f5982c3aeb6633bce7708fe43e4dddd8510ad27b626655af6c31ad75`.

Перед каждым прогоном на хосте `docker ps --no-trunc` (пусто). Один образ `f-logic-dev:1.56.1`, команды через `run-one.sh` (эквивалент `./dev/f-logic test:select`).

| Check | Итог |
|-------|------|
| cases | 11/11, exit 0 |
| regression | 20/20, exit 0 |
| architecture | 10/10, exit 0 |
| registry RUN-F4 | 1/1, exit 0 |

[green.json](./green.json): `revision` и `greenSha256` совпадают с `context 0028/0003`. C1–C3 отмечены в [0000-search.md](../../0000-search.md). Корень **in-progress**, ревью implementation корня не проводилось.