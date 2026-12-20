# 0100 — карта ID → тесты

| ID | Файл | Имя теста | Утверждение |
|---|---|---|---|
| (реестр) | `test/contract/publication-keys.test.mjs` | `реестр 0002 — publication-keys и publications…` | Оба файла публикаций в области `network-panel` |
| PUB-06.01 | `test/contract/publication-keys.test.mjs` | `PUB-06.01 — вставка сети и сосед…` | `normalizePublicationIdentity` совпадает с эталоном A1 для plan/networks/outputLinks; ключ `green_1` North стабилен при смене n*; оба пути (`section-run`, `config-editor`) |
| PUB-06.02 | `test/contract/publication-keys.test.mjs` | `PUB-06.02 — смена владельца global…` | При shuffle global меняется только `ownerSectionId`; переименование сети — remove/upsert в `compareWirePlans` |
| PUB-09.01 | `test/module/publications.test.mjs` | `PUB-09.01 — вставка, перестановка и rename…` | `targetKey` стабилен при смене `deviceId`; индекс и публикация согласованы |
| PUB-09.02 | `test/module/publications.test.mjs` | `PUB-09.02 — удаление и одноимённый блок…` | Новый одноимённый блок — новый `targetKey`; старый недоступен; неоднозначное соответствие отклонено |

Перенос из реестра пилота: поведение `section-compile` (локальные одноимённые сети, владелец global) дополняется, не дублируется — регрессия остаётся в `section-compile.test.mjs` / `wire-scope.test.mjs`.