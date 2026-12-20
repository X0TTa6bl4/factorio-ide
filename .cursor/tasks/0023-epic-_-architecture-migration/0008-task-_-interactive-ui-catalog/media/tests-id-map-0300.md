# 0300 — карта ID (CAT-04)

| ID | Файл | Имя теста | Что ловит |
|---|---|---|---|
| CAT-04.01 | `test/integration/network-catalog.test.mjs` | `CAT-04.01 — единый URL модуля…` | `import-oracle` (isolated + stand source); `readNetworkPanelModuleUrl`; `destroyStand` / `remountStand`; `readStandLifecycle`; якорь и соседнее превью |
| CAT-04.02 | тот же | `CAT-04.02 — ui/tests/check.mjs…` | Наличие блока аудита в `check.mjs`; `a11y-harness` структура/клавиатура 390/1440 |
| (регрессия) | тот же | CAT-01…03, реестр | Без изменений ожиданий 0100/0200 |
| (аудит Docker) | `ui/tests/check.mjs` | — | `#network-connections-preview`, скриншоты, axe 390/1440, клавиатура стенда (CAT-04.02 ручной/CI контур) |