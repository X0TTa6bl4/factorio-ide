# 0400 — карта ID (TESTS)

| ID | Файл | Имя теста | Суть |
|---|---|---|---|
| UI-05.01 | `test/ui-component/network-widget.test.mjs` | `UI-05.01 — identity-collision: фильтр…` | `identityCollisionFilterCases` + `twinGreenFilterCases`; `readFilterProbe` по ключам и per-network |
| UI-05.02 | тот же | `UI-05.02 — отсутствующий терм…` | Пустой hint `Нет сигналов по фильтру`, 0 ключей; после очистки — порядок сетей и раскрытия links |
| UI-08.01 | тот же | `UI-08.01 — удаление вклада, сигнала и сети…` | Patch вклада → disclosure; удаление copper → summary green_1; удаление local → summary red_1 |
| UI-08.02 | тот же | `UI-08.02 — фильтр скрывает цель…` | Фильтр скрывает jump → фокус в `.fl-input`; `focusFilter()`; `setData` + `focusOwner: workspace` не крадёт внешний фокус |
| UI-08.03 | тот же | `UI-08.03 — focusOwner workspace…` | Patch с `focusOwner: workspace` — нет focusin на disclosure/фильтр (журнал `readFocusinLog`) |

Фикстуры: `filter-oracle.mjs`, `focus-oracle.mjs`; стенд: `isolated.html` (external focus, filter probe, focusin, `focusOwner`).