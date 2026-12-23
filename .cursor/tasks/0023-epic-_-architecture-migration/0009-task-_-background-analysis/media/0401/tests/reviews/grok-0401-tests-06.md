Verdict: PASS
Executor: grok
TESTS PASS SHA256=e912d3881baf95a8da65b153031bacd0603d043b055dae883d7257000e9dba1c

Задание `0401-editor-verification.md` · TESTS · индекс 6 · полное после решения I04/I06 · preview 35 файлов · предыдущая [grok-0401-tests-05.md](./grok-0401-tests-05.md) (PASS утратил силу).
Контракт [0400](../../../../0400-editor-worker.md)/[0401](../../../../0401-editor-verification.md). `pages/` и `src/` на TESTS не менялись. Diff этапа: четыре файла vs review 5.
Перепроверено: I04/I06 — RED [iter6-i06-before.log](../contract/iter6-i06-before.log) `1 !== 0`; GREEN [iter6-i06.log](../contract/iter6-i06.log), [iter6-i04.log](../contract/iter6-i04.log), [iter6-list.log](../contract/iter6-list.log).
I04 и I06: без своего черновика до Play ждут `CONFIGURATION_EXAMPLE` и видимый `red_1`. I06 закрывает шесть пунктов 0400; пауза 1500 мс снята. Свой черновик фикстуры у BG-READY.01 — другое условие.
Контроль отвергает пустую панель и принимает `red_1`; живые I04/I06 требуют имя `red_1` и отсутствие `green_1`/`green_2`. Эталон сетей задан константами контракта.
Переиспользовано: CUT-02.01–03, T03, выборка §1, BG-03, BG-READY.01/02, T01/T02/T07/T09/T10, стенд — логи iter5/iter4/iter3; 31 файл без изменений. Согласованность: [iter6-i04-i06.md](../evidence/iter6-i04-i06.md), [id-results.md](../id-results.md).
