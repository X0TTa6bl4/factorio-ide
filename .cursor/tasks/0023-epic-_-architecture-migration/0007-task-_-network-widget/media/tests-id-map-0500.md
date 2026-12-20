# 0500 — карта ID (TESTS)

| ID | Файл | Имя теста | Суть |
|---|---|---|---|
| UI-06.01 | `test/ui-component/network-widget.test.mjs` | `UI-06.01 — 1000 сетей: patch…` | Монтаж 1000 сетей (`vm04`); раскрытия + scroll; patch одного канала; `readDomBudgetMetrics` vs эталон; `analyzeMutationBudget`; `anchorsAlive` соседей |
| UI-06.02 | тот же | `UI-06.02 — фильтр активен…` | Узкий фильтр `green_1000` → patch; widen oracle `filterWidenTerm: "red"`; `filterTermsCompared`; повтор patch → `ignored`, 0 мутаций |

Фикстуры: `dom-budget-oracle.mjs` (r02: терм widen `red`, см. [0500-tests-evidence-r02.md](./0500-tests-evidence-r02.md)); стенд: `isolated.html` (mutation/dom budget API; probe без stash), `harness.mjs` (disclosure probe в `group-body`).