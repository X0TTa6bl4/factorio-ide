---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/project/document.test.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/document-expectations.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-document.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Открыть проект и читать точную ревизию

[Контракт и критерии](./0000-document.md) · [Входы и регрессия](../0000-project.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/module/project/document.test.mjs` (модуль, Node). Все строки таблицы нужны в 0200.

База A — Content проекта « Демо » с новым UUID P, profile=base и factorioVersion из настоящего Catalog. В корне в порядке обхода папка f2 « Склад » и раздел s1 Main local с пустыми текстами. В f2 находятся раздел s9 North global с configuration «A😀B» и events «main(», затем пустая папка f6 «Архив». Вызвать open, сохранить S и R0 из ответа. Для проверок отказа open начать с действующей A и другого допустимого кандидата B с новым UUID и названием «Другой». После каждой ошибки B сравнить snapshot(R0) и чтение s9 активной A с исходником.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `PD-01` | Открыть Catalog.base по двум настоящим файлам. Передать version в фабрику и дважды вызвать create({name:" Демо "}). Первую выдачу без правок передать в open. Затем ещё раз create | У каждого Content свой канонический UUID, имя с пробелами, base, версия из Catalog и только s1 Main local с двумя пустыми строками. После open S новая, R=0, две D=0. Третий create не заменил первую сессию. Подмена версии при том же UUID обнаруживается. |
| C1 | `PD-02` | Проверить version и name по одному с пропуском, null, числом, лишним полем. Передать version="" и отдельно имя "" либо пробел с табуляцией. До open вызвать все четыре чтения с корректной формой | Ошибка формы и пустая версия дают invalid-input, пустое или пробельное имя — invalid-name. Чтения дают not-ready. После допустимого create и open данные доступны. |
| C1 | `PD-03` | Открыть A. Повторить с profile=space-age из второго Catalog и factorioVersion="2.0.0". Снова открыть тот же Content | У каждого открытия собственный UUID сессии, тот же P, r=0. Версия текста файла "2.0.0" сохраняется. Полная копия Content имеет исходные имена, области, дерево и тексты. D строго s9.configuration, s9.events, s1.configuration, s1.events, все 0. |
| C1 | `PD-04` | В B убрать по полю либо добавить постороннее в Content, Folder и Section. Отдельно испортить UUID, profile, factorioVersion="", type, scope, children, заменить один текст на null или число. У последнего s1 удалить events | invalid-input. Даже ошибка последнего документа сохраняет A целиком. Сами по себе пустые и незавершённые строки допустимы. |
| C1 | `PD-05` | В B передать дерево [], только f6, цикл f2→f2. По одному поставить s0, s01, f1 у раздела, f0, f01, s2 у папки. Затем повторить ID s9 у s1 или f2 у f6 | У дублей duplicate-id, в остальных случаях invalid-input. Нет зависания, замены или частичного индекса B. |
| C1 | `PD-06` | В B имя s1 равно A, A9b, строка из «A» и 119 цифр. Ошибочные варианты — пустое, 121 символ, «a», «1A», «A_», «Ё», «A» с конечным переводом строки, пробел по краю. В проекте и у папки проверить пробельные имена. Для s1 попробовать North и NORTH | Первые три допустимы без изменений. Недопустимые имена дают invalid-name, оба совпадения с s9 — duplicate-name. Вложенность не ограничивает проверку уникальности. |
| C1 | `PD-07` | В B поместить в events строку с записью уникальной метки в globalThis. В configuration поместить «Constant({». После успешного open вызвать snapshot и read. По отдельности повредить последний текст и профиль | Тексты хранятся буквально, метки нет до и после. Положительный контроль тестового наблюдателя устанавливает и снимает собственную метку. Повреждение типа текста или неизвестный профиль дают invalid-input и сохраняют A при отдельном отказе. |
| C2 | `PD-08` | Для s9.configuration запросить [0,4), [1,3), [0,0), [4,4). Для s1.events запросить [0,0) и [0,1) | Точные D со значением 0 и исходные границы. Строки «A😀B», «😀», "", "", "". Последняя попытка — invalid-input. |
| C2 | `PD-09` | У s9.configuration проверить [2,3), [1,2), [2,2), [3,1), [0,5). По одному from=-1, to=1.5, строка или небезопасное целое. Заменить kind на "code", sectionId на s99 или f2 | Только отсутствующий раздел s99 даёт unknown-id. Папка f2 вместо раздела, неверные границы UTF-16 и форма дают invalid-input. Допустимое чтение после каждого отказа остаётся прежним. |
| C2 | `PD-10` | В children при parentId=null читать с offset 0, 1, 2 и 3 при limit=1. Затем при offset=0 получить детей f2 с limit=3 и f6 с limit=1 | В корне total=2, страницы [f2], [s1], [], []. У f2 total=2 и [s9,f6], у f6 total=0 и []. Проверить закрытый NodeInfo, parentId, тип, имя, scope у разделов, childCount=2 или 0 у папок. Текстов и вложенных детей нет. |
| C2 | `PD-11` | При children поменять parentId на f99 или s1, затем по одному нарушить offset и limit. Для offset допустимы 0 и MAX_SAFE_INTEGER, для limit — 1 и MAX_SAFE_INTEGER. Для обоих попробовать −1, 0.5, строку и MAX_SAFE_INTEGER+1, для limit также 0. Искать North, NORTH, Архив и отсутствующее имя | У обоих неверных родителей invalid-parent, у чисел вне формы invalid-input. Большой offset даёт пустую страницу, большой limit с offset=0 даёт обе строки. Только North даёт NodeInfo s9 с parentId=f2. Прочие результаты поиска — null. |
| C2 | `PD-12` | У каждого чтения на корректном запросе изменить отдельно P, S или r=1. Повторить со старой R0 после открытия того же Content. Испытать также r=-1, дробь, строку, MAX_SAFE_INTEGER и +1 к нему, неверный UUID, лишнее и пропущенное поле каждого DTO | Правильная форма с чужим адресом, прежней S или недоступной версией, включая допустимый максимум, даёт stale. Ошибки формы дают invalid-input. Новая сессия читает оба документа. |
| C2 | `PD-13` | После открытия A изменить у вызывающего исходный текст, имя и порядок детей. Попробовать изменить отдельно выданные open, snapshot, read, children, findSection, включая вложенные D и childCount. Получить свежие выдачи в том же экземпляре. Во втором открыть B | Независимо от заморозки или копии, A осталась исходной на R0. Экземпляр B видит только B. DTO проходят structuredClone без функций, индексов, TextBuffer и служебных полей. При подмене сохранённой метки D или одного текста в контрольной копии сравнение должно упасть. |

## Политика импортов

C3, 0300. В `test/unit/architecture.test.mjs` добавить `test("PA-01", …)`. На временном дереве с Project, Catalog и Engine разрешён импорт project/index.js → project/document.js. Сопоставить полный перечень файлов с независимым обходом. По одному добавить импорт Project → Catalog, обратный из Catalog, реэкспорт Project → Engine, литеральный динамический Engine → Project, вычисляемый import(), node:fs, внешний URL, отсутствующий собственный файл и цикл. По каждому ожидать FAIL с соответствующей причиной и ребром или замкнутым маршрутом. После удаления одного дефекта PASS. На настоящем графе проверить исходники всех подключённых ролей. До 0300 показать отклонение разрешённого образца из-за отсутствия политики Project. Связи с Workers проверяются в PA-02 после допуска 0031.

## До реализации

Добавить путь этого файла в `EXPECTED_MODULE_TESTS` по [правилу RUN-F4](../0000-project.md#версии-и-проверки). `test-controls` — `PD-00`. Через публичный [Catalog.open](../../../../src/catalog/index.js) загрузить реальные main и qualities каждого профиля из `data/signal-catalog/2.1.24`. Сверить profile и version="2.1.24". На буквальном образце Snapshot A после structuredClone проверить отличие при подмене версии, удалении последней D или перестановке двух D.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/project/document.test.mjs --name PD-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить cases и regression. В 0300 и на корне нужны все четыре команды. PA-01 входит в architecture.

- `cases` — весь новый файл, 14 имён. PD-00, PD-01, PD-02, PD-03, PD-04, PD-05, PD-06, PD-07, PD-08, PD-09, PD-10, PD-11, PD-12, PD-13.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/project/document.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только PD-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
