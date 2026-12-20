# 0100 — карта ID (CAT-01)

| ID | Файл | Имя теста | Что ловит |
|---|---|---|---|
| CAT-01.01 | `test/integration/network-catalog.test.mjs` | `CAT-01.01 — из overview выбрать empty…` | Переключение фикстур без перезагрузки; один `instanceId`; нет legacy demo; счётчики DOM; запрет Worker/проекта; ключи overview |
| CAT-01.02 | тот же | `CAT-01.02 — раскрыть сеть и сигнал…` | Одновременные раскрытия; `needs-snapshot` / `invalid`; статус стенда; ровно один `setData` recovery; тот же документ и экземпляр |
| (реестр) | тот же | `реестр 0002 — network-catalog…` | `network-panel` + профиль `browser` в `dev/runner-test-registry.mjs` |