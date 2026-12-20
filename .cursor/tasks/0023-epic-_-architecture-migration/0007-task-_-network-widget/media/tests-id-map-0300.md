# 0300 — карта ID (TESTS)

| ID | Источник | Имя теста | Суть |
|---|---|---|---|
| UI-04.01 | `network-widget.test.mjs` | `UI-04.01 — два экземпляра: patch, red клавиатурой…` | Два инстанса, patch×2, red Enter / green click, NAV-05 payloads, уникальные `nw-*` id |
| UI-04.02 | тот же | `UI-04.02 — destroy с отложенной работой…` | Двойной destroy, нет артефактов, один navigate, второй экземпляр жив |
| UI-04.03 | тот же | `UI-04.03 — onLayoutChange только от пользователя…` | `initialLayout`, ручная группа → один layoutChange; setData/patch/сессия — нет; без storage |

Регрессия в том же файле: UI-01.01–01.03, UI-02.01–02.02, UI-03.01–03.02, UI-07.01–07.02.