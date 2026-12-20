# Grok: IMPLEMENTATION 01 — 0023/0007/0200
- **Задание:** `0200-patch-session.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `ce7f1ff4a2d6bdb59e7f625f5dffa2893648f075c8ae3e1409d32ce07d2ad2dc` — [grok-0200-tests-01.md](./grok-0200-tests-01.md).
- **GREEN:** управляющий **28/28** — [network-widget-green-r01.log](./network-widget-green-r01.log); [0200-implementation-evidence.md](./0200-implementation-evidence.md).

### 0200-I01 — правка frozen `isolated.html` на IMPLEMENTATION
- **Место:** `test/fixtures/network-widget/isolated.html` (манифест TESTS rev.1).
- **Критерий:** IMP не меняет утверждённые fixtures; `check` → `changed` кроме `ui/widgets/network-panel/*.mjs` (продукт в манифесте).
- **Факт:** `check` mismatch — также `panel.mjs`/`render-dom.mjs` (ожидаемо); **frozen drift** — `isolated.html`.
- **Первый шаг:** **TESTS r02** — зафиксировать или откатить правку `isolated.html`, обосновать в evidence; новый `preview`/`save`; RED по новым ID на stub при необходимости.
- **Затем IMP:** без правок frozen; **28/28**; `check` — только продуктовые `.mjs` виджета.