# 0028/0003/0100 — TESTS после Q13 (попытка 3)

## Изменения (только тесты)

| Файл | Суть |
|------|------|
| `test/contract/catalog/search.test.mjs` | CS-07 по Q13: `forbiddenIds` без `quality/normal`, добавлен `quality/quality-unknown`; пять grade `quality/*` в space-age обязательны, в base отсутствуют; явная проверка `virtual/signal-any-quality` |
| `0100-tests.md` | Уточнена строка CS-07 без ослабления сравнения множества |

`src/catalog/*` не менялся. RUN-F4 / `expected-cleaned-suite.mjs` без правок.

## Прогоны (`docker ps --no-trunc` пуст)

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/catalog/search.test.mjs --name CS-00   # exit 0
./dev/f-logic --timeout 600 test:select --file test/contract/catalog/search.test.mjs               # exit 0, 11/11
./dev/f-logic --timeout 600 test:select --file test/contract/catalog/search.test.mjs --name CS-07   # exit 1 (чувствительность, tail)
# восстановлен tail → повтор CS-00 exit 0
```

## Журналы (-03)

- [test-controls-03.log](./test-controls-03.log)
- [cases-full-03.log](./cases-full-03.log)
- [sensitivity-red-03.log](./sensitivity-red-03.log)

## green.json

После CS-00 выполнить в каталоге `implementation/` (Docker на хосте):

`sh run-green-03.sh` или `node compute-green-03.mjs` — пересчитает `revision` по inputs шага и `sha256` журнала `test-controls-03.log`.

Если исполнитель не смог запустить скрипт: управляющий берёт `revision`/`greenSha256` из `python3 -B .cursor/scripts/workflow.py context 0028/0003/0100` и сверяет с [implementation/green.json](./implementation/green.json).

0200 не возобновлялся.