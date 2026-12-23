Verdict: PASS
Executor: grok
TESTS PASS SHA256=9a7ae2e140061afdf50eb905e8b9161c2430d14532d82471e0b1a2b0d0231811

Задание: 0402-runner-evidence.md. Этап TESTS, индекс 4, полное ревью в новом чате: RUN-F1–F4 и регрессия RUN-01…RUN-05. Версия preview: review=4, count=20, sha256=9a7ae2e140061afdf50eb905e8b9161c2430d14532d82471e0b1a2b0d0231811. Предыдущая сводка: [grok-0402-tests-03](./grok-0402-tests-03.md).

Охват: RUN-F1, RUN-F2 в runner-cli; RUN-F3 в runner-selection; RUN-F4 в runner-acceptance. Журналы: [runner-cli](../runner-cli.log), [runner-selection](../runner-selection.log), [runner-acceptance](../runner-acceptance.log). Регрессия RUN-01.01–03, RUN-02.01–03, RUN-03.01–02, RUN-05.01–02 зелёная в тех же журналах.

RED: F1 — код 0 на смешанном --file до запуска; F2 — пустой stderr у --list --name; F3 — dependencyMap {}; F4 — живой runTests("test/unit"), fastMatchesCommands false на строке 195. Манифест: три теста и фикстуры runner-cli, runner-selection, runner-acceptance, discovery-alignment; код раннера не входит.

RUN-F4-BREAK закрыт: SNIPPET_FAST_DUPLICATE_UNIT_ROOT — четыре корня и повтор test/unit; breaksSuiteOnTamperedPlanning истинен только при baseline.fastMatchesCommands && !bad.fastMatchesCommands. Без !fastDuplicate контроль был бы ложным: после Set набор совпадает с SNIPPET_FAST_ALL_NODE_ROOTS. Пропуск уровня, неверный профиль и фикстура по-прежнему ломают fastMatchesCommands. Противоречий между F1–F4 нет.
