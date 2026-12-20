# Grok: TESTS 01 — 0023/0005/0300
- **Задание:** `0300-browser-effect.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=5429497f4a19f01b4ead5b613584327ee504ae8db4cfb6e6aec1da2bd1fc3c60
- **ID:** NAV-04.01/04.02 + контроль defer — [tests-id-map-0300.md](./tests-id-map-0300.md); `browser-open-port.mjs`, host/oracle фикстуры.
- **RED:** NAV-04.01 (устаревший defer портит UI B), NAV-04.02 (`showSectionCalls`>1); [navigation-browser-red.log](./navigation-browser-red.log).
- **Регрессия:** NAV-01…05, workspace, `section-navigation` — зелёные в перечне 0300 ([0300-tests-evidence.md](./0300-tests-evidence.md)).
- **Реестр:** integration + профиль `browser` в `network-panel`.
- **IMPLEMENTATION:** сессия перед rAF, идемпотентный `restoreEditorFocus`; GREEN по 5 файлам test:select.