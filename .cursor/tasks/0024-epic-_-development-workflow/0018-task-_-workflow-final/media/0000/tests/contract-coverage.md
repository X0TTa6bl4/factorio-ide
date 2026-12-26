# Покрытие TESTS 0018 · попытка назначения 6

P(18): **exitCode=1**, duration **794.354** с, `Ran 9 tests`, `FAILED (failures=7)`.  
Команда: `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w18.py' -v`, лимит 3600 с.  
Лог: [runs/0100/6-20261226050349/unittest-w18.log](runs/0100/6-20261226050349/unittest-w18.log) (222 строки, полный stdout/stderr).  
JSON: [run-summary.json](runs/0100/6-20261226050349/run-summary.json) (`assignmentAttempt=6`).  
`.exitcode`: `1`.  
Живой media 0012: `live0012MediaUnchanged=true`.

После финального P(18) тесты не менялись. Покрытие попыток 4 и 5 не является текущим.

## ID → исход по логу P(18) попытки 6

| ID | Исход | Доказательство в логе |
|----|--------|------------------------|
| W18-meta-docker-w16-02 | GREEN | первый SUBTEST; `test_W18_00_docker_and_meta` ok |
| W18-meta-historical | GREEN | SUBTEST; метод ok; check-commit через `.cursor/scripts/test_manifest.py` |
| W18-meta-all-composition | GREEN | SUBTEST; метод ok; discover ALL/BASE, включая `test_w03.py`/`test_w09.py`/`test_w10.py`/`test_w11.py` |
| W18-meta-ops-18 | GREEN | SUBTEST; метод ok |
| W18-meta-docker-cleanup-source | GREEN | SUBTEST; метод ok |
| W18-01-a-strict | GREEN | SUBTEST; `test_W18_01` ok |
| W18-01-a-standard | GREEN | SUBTEST; метод ok |
| W18-01-a-light | GREEN | SUBTEST; метод ok |
| W18-01-b-strict-missing-tests-pass | GREEN | SUBTEST; метод ok |
| W18-01-b-standard-missing-final-green | GREEN | SUBTEST; метод ok |
| W18-01-b-light-missing-evidence | GREEN | SUBTEST; метод ok |
| W18-01-c-observer-close | GREEN | SUBTEST; метод ok |
| W18-01-sensitivity-e2e | GREEN | SUBTEST |
| W18-01-sensitivity-resume | RED продукта | FAIL: resume с `launch=L9` прошёл как OK/`recovered` |
| W18-01-sensitivity-package | GREEN | SUBTEST |
| W18-02-a-resume-fixup | RED продукта | FAIL: resume `INVALID`/`payload_unknown`, `blocked` остаётся |
| W18-02-b-architecture-gate | RED продукта | FAIL: после рестарта зависимость не открыта, `WAIT`/`active` A5 |
| W18-02-c-live-queue | RED продукта | FAIL: снимок приёмки не видит запись media 0012 |
| W18-02-c-historical-0023 | GREEN | SUBTEST без FAIL |
| W18-02-c-tamper-copy | GREEN | SUBTEST без FAIL |
| W18-02-d-return-new-launch | RED продукта | FAIL: resume восстановил `A14`, new-launch `active_assignment` |
| W18-02-e-no-owner | GREEN | SUBTEST без FAIL |
| W18-02-e-mid-tests-return | GREEN | SUBTEST без FAIL |
| W18-03-a-complete | GREEN | SUBTEST; `test_W18_03` ok |
| W18-03-a-missing-verify-log | GREEN | SUBTEST; метод ok |
| W18-03-a-missing-w14 | GREEN | SUBTEST; метод ok |
| W18-03-a-lost-variant | GREEN | SUBTEST; метод ok |
| W18-03-a-bad-revision | GREEN | SUBTEST; метод ok |
| W18-03-a-wrong-summary | GREEN | SUBTEST; метод ok |
| W18-03-a-p12-only-final | GREEN | SUBTEST; метод ok |
| W18-03-a-bad-receipt | GREEN | SUBTEST; метод ok |
| W18-03-a-foreign-green | GREEN | SUBTEST; метод ok |
| W18-x-fake-close | GREEN | SUBTEST; `test_W18_fake_ok_without_effect` ok |
| W18-x-fake-architecture | GREEN | SUBTEST; метод ok |
| W18-x-fake-journal-envelope | GREEN | SUBTEST; метод ok |
| W18-preview-manifest-note | GREEN | SUBTEST; `test_W18_preview_inputs` ok |
| W18-reassert-bundles | RED | FAIL: P(12) exit 1; BASE и P(04/06/07/15/16) до P(12) не упали |
| W18-meta-ops-aggregate | RED | FAIL: операции без эффекта CLI `['stats']` после RED W18-02-b |
| W18-03-b/c/d | NOT_RUN | 0300 |

Сообщение reassert в логе P(18) содержит полный stdout/stderr вложенного P(12).

## P(12) внутри P(18)

| ID | Исход |
|----|--------|
| W12-01-a/b/c/x, W12-01-sensitivity | GREEN |
| W12-02-a/b/c/x | RED: resume `payload_unknown` |
| W12-02-d | GREEN |
| W12-02-sensitivity | RED: resume с `L9` даёт OK |
| W12-03-a | RED: после resume зависимость не открыта, `WAIT`/`active` A4 |
| W12-03-b/d/x | GREEN |
| W12-03-c | RED: снимок приёмки пропускает media 0012 |
| W12-03-sensitivity, prove_red, A1–A6 | GREEN |

## Замечания review 5

| ID | Статус по attempt 6 | Основание |
|----|---------------------|-----------|
| T18-B1, B2, B4, B7, B14 | закрыты ранее, без регрессии | W18-01-a GREEN; ARCHITECTURE_REQUIRED после close; fake-контроли GREEN; живой цикл до product-skip; полный лог 222 строки |
| T18-B3, B5, B6, B8, B9, B10, B11, B12 | закрыты review 5, без регрессии | маршруты STRICT/LIGHT, W12-02, рестарт W12-03, mid-tests, комплект, ALL-discover и resume-контроль сохранены |
| T18-B13 | состав входов передан | [preview-inputs-attempt6.json](preview-inputs-attempt6.json): добавлены `test_w03.py`, `test_w09.py`, `test_w10.py`, `test_w11.py`, `.cursor/scripts/test_manifest.py` и входы historical check-commit. SHA пересчитает управляющий |

Оставшиеся FAIL review 5 признал RED продукта на достижимом маршруте. Ожидания resume OK / new-launch / открытие зависимости не ослаблялись. `workflow_v2` не менялся.

## Дефекты продукта (TESTS не чинит `workflow_v2`)

1. Resume после CLI `block`: [defects/W18-02-a-resume-block.md](defects/W18-02-a-resume-block.md)
2. Resume не сверяет `launch`: [defects/W18-01-sensitivity-resume-launch.md](defects/W18-01-sensitivity-resume-launch.md)
3. Resume после `return` восстанавливает назначение: [defects/W18-02-d-resume-restores-assignment.md](defects/W18-02-d-resume-restores-assignment.md)
4. Resume после architecture восстанавливает назначение: [defects/W12-03-a-resume-restores-assignment.md](defects/W12-03-a-resume-restores-assignment.md)
5. Продуктовый снимок пропускает media 0012: [defects/W18-02-c-product-snapshot-skips-0012-media.md](defects/W18-02-c-product-snapshot-skips-0012-media.md)

## Входы манифеста

Состав для управляющего: [preview-inputs-attempt6.json](preview-inputs-attempt6.json). Это не манифест. Review 5: 126 файлов, SHA256=`5d1450674a1ac4ba44f695868d3eb31b38ff52171ab4e83d80fe58a75de1eba3`. Ожидаемый раскрытый состав attempt 6: 140 файлов. Корень 0000, сводки reviews/ и продукт `workflow_v2` исключены. Save/check не выполнялись.
