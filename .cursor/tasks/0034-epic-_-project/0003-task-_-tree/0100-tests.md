---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/contract/project/tree.test.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/document-expectations.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-tree.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Изменить дерево с сохранением идентичности

[Контракт и критерии](./0000-tree.md) · [Входы и регрессия](../0000-project.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/contract/project/tree.test.mjs` (контракт, Node). Все строки таблицы нужны в 0200.

Открыть A через 0001. Корень [s1 Main local, f2 «Склад», s4 West local]. В f2 дети [s9 North global, f6 «Архив»], f6 пустая. В Main тексты «North» и «North.main(», в остальных пустые. База B получается строго из A двумя вставками через 0002 в s9. Сначала configuration «Constant({», затем events «main(». Итого r2, обе D s9 равны 1. На каждом переходе использовать фактическую базу и свежий operationId, если не задан повтор. В таблице показаны поля команд в порядке [справочника](../../../docs/v2/modules/project/contract.md#project--editor-analyzer-storage), в записи передавать по именам.

Сверять точную выдачу с [контрактом](./0000-tree.md#контракт). После **каждой** операции читать snapshot и все изменяемые страницы children, проверять childCount, поиск по старому и новому имени, порядок всех D и read обоих затронутых текстов. При отказе сверять всю базу с запомненным допустимым состоянием. При успешном изменении в пределах строки r увеличивается на один на каждое действие, кроме явно указанных тождеств и повторов. Сравнить каждый этап до следующего, без переоткрытия для восстановления индексов.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `PR-01` | A. Создать папку « Полка » в корне без index. В ней создать East без index и scope, затем South с index=0, scope=global | f7 в корне на позиции 3, имя с пробелами. s10 East на позиции 0 local, затем s11 South на позиции 0 global перед East. Оба текста новых разделов пусты, у каждого ровно две D=0. r1, r2, r3. |
| C1 | `PR-02` | B. copySection(s9,NorthCopy,null,1). Изменить s9.configuration на «X» с базой 1, у копии events на «Y» с базой 0 | На r3 корень [s1,s10,f2,s4], s10 global с обоими текстами B и D=0, у s9 обе D=1. На r4 у s9 X и «main(», D=2,1. На r5 у s10 «Constant({» и Y, D=0,1. Ссылки Main буквально прежние. |
| C1 | `PR-03` | A. Скопировать s1 в f2 с именем Mirror без index. Отдельно для createFolder, createSection, copySection с родителем f2 проверить index 0, 2, 3, −1, 1.5, строку, MAX_SAFE_INTEGER, MAX_SAFE_INTEGER+1 | У Mirror ID s10, local, обе прежние ссылки на North и позиция 2. Допустимы 0 и 2, остальные дают invalid-input. Следующая корректная попытка после каждого отказа получает тот же первый свободный f7 либо s10. |
| C1 | `PR-04` | A. Удалить s9, создать North в корне. Удалить f6, создать папку в f2. Отдельно открыть A с заменой s9 на s9007199254740992, создать East. Отдельно начать с одного Main и создать первую папку | Имя North снова доступно, но ID s10. Удалённый s9 даёт unknown-id. Вместо f6 создана f7. У большого ID следующий s9007199254740993. Первая папка — f1. |
| C2 | `PR-05` | B. move(s1,null,2), затем move(s1,null,0), move(f2,null) без index. Перенести s9 в корень на 1. В новом B повторить move(s1,null,3) | Корни [f2,s4,s1], [s1,f2,s4], [s1,s4,f2], [s1,s9,s4,f2]. У f2 осталась f6, s9 получил parentId=null с прежними текстами, global и двумя D=1. Отдельный индекс 3 после извлечения даёт invalid-input. |
| C2 | `PR-06` | В B переименовать f2 в « Запас », s9 в NORTH, сделать s9 local, затем снова global. Переименовать проект в « Проект » | Имена сохранены без обрезки. У прежнего North поиск даёт null после переименования, у NORTH прежний s9. Обе смены scope допустимы. Main продолжает ссылаться на North. Не изменились P, S, ID, тексты и D. Итог r7. |
| C2 | `PR-07` | A. Для createSection, copySection(s4,…) и rename(s4,…) задать North, NORTH, недопустимое начальное «a», пустое имя, 121 знак и допустимые 1 и 120 символов по PD-06. Для createFolder, rename(f2,…) и renameProject дать пробельное имя | Первые два совпадения с вложенным разделом — duplicate-name. Ошибки имён — invalid-name. Границы 1 и 120 проходят с точным именем. Все отказавшие операции оставляют r0. |
| C2 | `PR-08` | A. Попытки move(f2,f2), move(f2,f6). Для всех команд размещения задать parentId=f99 либо s1, отдельно попробовать создать папку внутри f6 | Ошибки invalid-parent при самоссылке, цикле, пропавшем или неподходящем родителе. Допустимая вложенность получает f7 под f6 с childCount=0 у f7 и 1 у f6. |
| C2 | `PR-09` | B. Попытаться удалить f2. Удалить s9, проверить ссылки Main и оба чтения s9. Снова попробовать удалить f2, затем убрать f6, f2, s4 и попытаться удалить s1 | Дважды nonempty-folder, даже когда осталась только пустая подпапка. После удаления s9 r3, в Main сохранились ссылки, s9 не найден, read обоих видов даёт unknown-id. После трёх удалений r6 и две D s1. Последнее удаление даёт last-section. |
| C2 | `PR-10` | B. По отдельности rename(s1,Main), setScope(s9,global), move(s9,f2,0), move(s4,null) без index, renameProject с текущим именем | В каждом случае changed=false, previous=r=2, без nodeId, documents=[]. При move(s4,null) итоговый index=2. Ни порядок, ни одна версия текста не изменились. |
| C3 | `PR-11` | Из A подготовить rename s9 на East при baseRevision=0. Изменить текст s1 через 0002 и подать подготовленный rename. Затем принять rename при базе 1, подать правку ещё не изменённого s9.events при D=0 | Первая структурная команда даёт base-mismatch на r1, версия s1.configuration=1. После нового rename r2 и всё ещё s9. Текстовая правка допустима, r3 и D событий s9 равна 1. |
| C1 | `PR-12` | B. Выполнить copySection(s9,East,f2) и повторить тот же вход с переставленными ключами. С тем же ID сменить имя на South. С новым ID и базой 2 подать исходную команду с именем South. Создать South при базе 3 | Один s10 на позиции 2 в f2, у повтора то же решение с previous=2 и r3. Подмена даёт invalid-input, старая база — base-mismatch. Следующий ID s11 и r4. |
| C3 | `PR-13` | Для каждой из восьми допустимых команд в A по одному добавить неизвестное или убрать обязательное поле, испортить baseRevision значениями −1, дробь, "0", MAX_SAFE_INTEGER+1. Отдельно базы 1 и MAX_SAFE_INTEGER. Задать отсутствующий id=s99 в командах с id. Для setScope и copySection выбрать папку. Для setScope и createSection передать scope="private" | Неверная форма, тип узла или scope — invalid-input. Обе допустимые будущие базы — base-mismatch. Отсутствующий адрес — unknown-id. Для удаления и перемещения взять s4, для копии s9, для rename и setScope — s1. Новые имена East, parentId=null, scope=global. |
| C3 | `PR-14` | B. Перенести f2 на позицию 0, получить snapshot(r3) и передать ровно его content в open нового экземпляра. По одному убрать events s9, подменить его на пустую строку или поменять порядок s1 и s4 в контрольной копии | На r3 документы идут парами s9, s1, s4, версии 1,1,0,0,0,0. После открытия тот же P, новая S, r и все D нулевые. Через read видны оба незавершённых текста s9, ссылки Main и две пустые строки West. Отсутствие поля отвергает open, допустимые искажения обнаруживают независимые сравнения чтения и порядка. |

## До реализации

Добавить путь этого файла в `EXPECTED_CONTRACT_TESTS` по [правилу RUN-F4](../0000-project.md#версии-и-проверки). `test-controls` — `PR-00`. На 0001–0002 собрать B публичными вызовами. Известные тексты, порядок и все D сверить через read, children и snapshot. При сохранённой R обнаружить перестановку разделов, потерю events и подмену global на local в копиях.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/project/tree.test.mjs --name PR-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Все четыре команды обязательны в 0200 и на корне. PR-14 проверяет настоящий повторный вход open в память без кодека 0039.

- `cases` — весь новый файл, 15 имён. PR-00, PR-01, PR-02, PR-03, PR-04, PR-05, PR-06, PR-07, PR-08, PR-09, PR-10, PR-11, PR-12, PR-13, PR-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/project/tree.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только PR-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
