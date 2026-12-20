# 0200 — карта ID → тесты

| ID | Файл | Имя теста | Утверждение |
|---|---|---|---|
| PUB-03.01 | `test/module/publications.test.mjs` | `PUB-03.01 — оба пути запуска…` | `buildPublicationConnections` совпадает с эталоном: локальные `green_1` в s2/s3, global `red_1` с `sectionId: null`; dual-порт in+out в одной строке; `section-run` и `config-editor` |
| PUB-03.02 | `test/module/publications.test.mjs` | `PUB-03.02 — неверный цвет, неполный…` | `resolvePublicationPortBinding` отклоняет wrong-color, incomplete, ambiguous; для s2 не выбирает провод s3 |
| PUB-03.03 | `test/contract/publication-keys.test.mjs` | `PUB-03.03 — именованное событие…` | `publicationNavigationTargets`: у named нет `bindingId`, у явных привязок свой ID и цвет; в цели нет `wireId`/`networkId` |

Регрессия 0100: PUB-06.01, PUB-06.02, PUB-09.01, PUB-09.02 — без изменений утверждений.