# 0100 — карта ID (CUT-01)

| ID | Файл | Имя теста | Что ловит |
|---|---|---|---|
| CUT-01.01 | `test/module/analysis-controller.test.mjs` | `CUT-01.01 — подтвердить A, B…` | Fake-часы: 2 local, heavyDue 1600, 1599→0 heavy, 1600→1 для C; пробел в 700 сдвигает срок на 1700 |
| CUT-01.02 | тот же | `CUT-01.02 — откат…` | `revertToConfirmedGraph` до срока → 0 heavy; поздний `resolveHeavy` не публикует stale, актуальный graph-c2 |
| CUT-01.03 | тот же | `CUT-01.03 — явный шаг…` | `runExplicitInspect` до дедлайна; смена `activeSection` блокирует чужую публикацию; `dispose` снимает таймеры |
| (реестр) | тот же | реестр 0002 | Область `network-panel` |
| (заглушка) | тот же | контроль заглушки | `ANALYSIS_CONTROLLER_STUB_MARKER` |

Перенос из реестра: BG-02 (debounce/revert), BG-05 (explicit step / pending) → CUT-01.02/CUT-01.03.