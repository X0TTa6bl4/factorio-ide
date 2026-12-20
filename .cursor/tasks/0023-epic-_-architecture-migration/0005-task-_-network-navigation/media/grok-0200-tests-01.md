# Grok: TESTS 01 — 0023/0005/0200
- **Задание:** `0200-event-targets.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=7e6cbdf8f8c1cc11927a5ea6099945e729e43cfbf4e6a3ba7ae903bdeae6e05c
- **ID:** NAV-03.01/02 (module), NAV-05.01/02 (contract) — [tests-id-map-0200.md](./tests-id-map-0200.md); oracles events/commands; `validateNavigationCommand` заглушка.
- **RED:** **30/3** (33 теста) — NAV-03.01 (события/bindingId), NAV-05.01 (заглушка), NAV-05.02 (`missing-target` вместо `ambiguous-target` до 0200 IMP); [navigation-targets-red.log](./navigation-targets-red.log).
- **Контроль:** NAV-03.02 pass; NAV-01/02 регрессия; keys/workspace/config-blocks зелёные.
- **IMPLEMENTATION:** `validateNavigationCommand`, расширить `runNavigationIntent`; GREEN **33/33**; регрессия 0100 сохранена.