# 0500 — карта ID → тесты

| ID | Файл | Имя теста |
|---|---|---|
| PUB-05.01 | `test/module/publications.test.mjs` | PUB-05.01 — два подписчика после принятого тика: одинаковый результат, повтор без новых агрегаций |
| PUB-05.02 | `test/module/publications.test.mjs` | PUB-05.02 — шаг, back и смена плана: растущий order, tick может уменьшаться |
| PUB-08.01 | `test/performance/publication-budget.test.mjs` | PUB-08.01 — 1000 сетей: один канал, оба пути запуска, back и эталон вне измерения |
| PUB-08.02 | `test/performance/publication-budget.test.mjs` | PUB-08.02 — historyCaptures и лимит чтений; контроль двойного чтения нарушает бюджет |
| PUB-08.03 | `test/performance/publication-budget.test.mjs` | PUB-08.03 — +2/−2 при нуле и импульс на своём тике |