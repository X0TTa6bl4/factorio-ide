# 0300 — карта ID тестов (projection-versions)

**TESTS r02:** эталон `versions-oracle.mjs` — CT-05 `remove`+`upsert` в одном пакете; `version <= baseVersion` до stale `ignored`.

| ID | Файл | Имя теста |
|---|---|---|
| реестр | `test/contract/projection-versions.test.mjs` | `реестр 0002 — projection-versions.test.mjs зарегистрирован в области network-panel` |
| CT-04.01 | тот же | `CT-04.01 — A/v10→12, повторы и поздние v10/v11 ignored` |
| CT-04.02 | тот же | `CT-04.02 — needs-snapshot до базы и восстановление полным v13` |
| CT-04.03 | тот же | `CT-04.03 — скачок 10→13, сессия B и фильтр поставщика` |
| CT-05.01 | тот же | `CT-05.01 — invalid пакет и конверт без частичного коммита` |
| CT-05.02 | тот же | `CT-05.02 — конфликты invalid и допустимое удаление родителя` |
| RED-контроль | тот же | `контроль TESTS — заглушка versions предъявляет маркер RED` → `PROJECTION_VERSIONS_STUB_MARKER` |

## Регрессия (обязательный перечень шага)

Те же три файла, без новых ID — см. `0300-atomic-versions.md`.