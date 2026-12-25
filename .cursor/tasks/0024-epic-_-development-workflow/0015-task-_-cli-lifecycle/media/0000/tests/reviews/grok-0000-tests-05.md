Verdict: CHANGES_REQUIRED
Executor: grok

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап: TESTS · запуск 1 · попытка 5/6 · сквозной индекс 5 · исполнитель grok
Предыдущая сводка: [grok-0000-tests-04.md](./grok-0000-tests-04.md). Открытые ID: T15-B1, T15-B6. Ранее закрытые проверены на регрессию.
Объём: повтор после правки `test_w15.py`, `w15_support.py`, `test_w05.py`, `w04_support.py`. Preview 52 пути, SHA256 `54cb30f8c4912823682bd27998800447831f382cddf2035b9e32ccf217510849` совпал; продукт не входит.
Доказательства: [5-w15-r1/unittest.log](../runs/0100/5-w15-r1/unittest.log) (P(15), 23.712 с, exit 1, 51 FAIL), [5-reapprove](../runs/0100/5-reapprove/), [contract-coverage.md](../contract-coverage.md). RED approve без `planned` сохранён. T15-B1 закрыт: MISSED без FIX, findings с `location`, `attemptsConsumed` не растёт. T15-B6 закрыт: `F-W15-NL-1`/`F-L1` с `location`, W05-03-a без посева decisions. Без регрессии: T15-B2–B5, B7–B10. В логе нет `W15-x-fake-review-ok`: вариант объявлен, но не исполняется.

## T15-B11. `W15-x-fake-review-ok` не входит в фактический прогон

- Место: `test_w15.py` `test_W15_fake_ok_without_effect`, вариант `W15-x-fake-register-ok`; [5-w15-r1/unittest.log](../runs/0100/5-w15-r1/unittest.log); [contract-coverage.md](../contract-coverage.md); план 0100 «фиктивный OK без эффекта»
- Критерий: каждый объявленный вариант должен исполниться; фиктивный OK review без записи PASS должен быть отвергнут наблюдателем. Пропуск варианта не закрывает контроль.
- Факт: после успешного отказа `assert_register_reserve_occupied` обработчик делает `return` из метода. В логе есть `SUBTEST W15-x-fake-approve-ok` и `W15-x-fake-register-ok`, строки `W15-x-fake-review-ok` нет, метод завершается `ok`. Таблица покрытия пишет GREEN для `W15-x-fake-*`. Тот же `return` был в попытках 2–4; логи тех прогонов тоже без `W15-x-fake-review-ok`. `test_W15_02_sensitivity` вызывает наблюдатель review, но заявленный вариант x не выполнен.
- Причина: успешный контроль резерва завершает весь метод, а не только subTest.
- Рекомендация: после отказа наблюдателя резерва не выходить из метода; выполнить `W15-x-fake-review-ok` и сохранить отказ фиктивного OK review без admissions. В логе должны появиться все три SUBTEST x. Сохранить текущие проверки B1/B6.
- Совместная проверка: P(15) лог содержит `W15-x-fake-approve-ok`, `W15-x-fake-register-ok`, `W15-x-fake-review-ok`; sensitivity review по-прежнему отвергает OK без PASS.

Открытые ID: T15-B11. Закрыты на этой итерации: T15-B1, T15-B6. Без регрессии: T15-B2, T15-B3, T15-B4, T15-B5, T15-B7, T15-B8, T15-B9, T15-B10. Конфликта контракта нет; пропуск варианта x не даёт полного контроля фиктивного OK.
