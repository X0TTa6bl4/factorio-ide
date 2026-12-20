# Grok: IMPLEMENTATION 01 — 0023/0007/0100
- **Задание:** `0100-mount-layout.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `ab60ba38d228ed0df53dab745ae6274701a17de6e8c99bcc003a7517a583dad2` — [grok-0100-tests-01.md](./grok-0100-tests-01.md).
- **Манифест:** `check` → **mismatch**; `changed`: `test/ui-component/network-widget.test.mjs`, `test/fixtures/network-widget/isolated.html`, `ui/widgets/network-panel/index.mjs` (продукт — ожидаемо).

### 0100-I01 — правки frozen TESTS на IMPLEMENTATION
- **Место:** `test/ui-component/network-widget.test.mjs`, `test/fixtures/network-widget/isolated.html` (манифест TESTS); вне манифеста — `src/modules/network-presentation/fixtures/index.mjs` (`overview`, см. [0100-implementation-evidence.md](./0100-implementation-evidence.md)).
- **Критерий:** IMP не меняет утверждённые проверки/фикстуры; `check` → `changed` кроме продуктовой заглушки/реализации в `ui/widgets/network-panel/index.mjs`.
- **Факт:** управляющий подтвердил **22/22** ([network-widget-green-r01.log](./network-widget-green-r01.log)); поведение UI-01 по evidence согласовано, но frozen-состав нарушен.
- **Первый шаг:** вернуть этап на **TESTS r02** — зафиксировать доработки oracle/assertions/`isolated.html` и обоснование `overview`; новый `preview`/`save`, контроль RED по заглушке сохранён.
- **Затем IMP:** только виджет под `ui/widgets/network-panel/` (+ допустимый `index.mjs`); GREEN **22/22**; `check` — без изменений frozen относительно TESTS r02.