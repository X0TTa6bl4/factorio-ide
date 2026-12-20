# BASE-03: crosswalk по строкам inventory

Строк inventory: **239** (назначено пилоту: 153, вне пилота: 86). Артефакт: [contract-crosswalk-inventory.json](./contract-crosswalk-inventory.json).

## TrainZero → 0010

- rail-stations-dispatcher: TrainZero загружает и разгружает партию железной руды → задача **0010**, exec: `rail-stations-dispatcher: TrainZero загружает и разгружает партию железной руды`

## Вне пилота

- test/browser/configure-page.test.mjs: редактор подсвечивает слова конфигурации и пути сигналов… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: ошибка открывает место в тексте, черновик возвращается со страницы событ… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: набор в незаконченном тексте принимает подсказку у каретки… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: каретка обновляет путь и знаки при вводе и удалении… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: сетевое имя завершается по Esc, Tab и клику без чужой подсказки… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: структурная вставка ведёт от класса к полю, значению и вложенности… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: форматирование, Tab и история действуют только в документе… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: компактное форматирование, каретка и маркер на обоих адресах… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: иконки отмены и повтора, tooltip и область хоткеев… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: ошибка запуска подчёркивается и уходит после исправления… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: номера строк прокручиваются вместе с кодом… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- test/browser/configure-page.test.mjs: ширина gutter зависит от числа цифр и не от stage… — Сохранить исходные утверждения и discovery. Если 0001 выявит общий helper пилота
- … ещё 74 строк в JSON

## Legacy вне пилота (кейсы)

- **ui/tests/check.mjs** (0008): каталог: структура, axe, модуль — запуск: отдельный Docker каталог ui/; снятие: 0008 переписывает каталог; 0011 снимает ui/tests/check.mjs после зелёного каталога
- **test/browser/display-settings.test.mjs** (0020 UI): размер, перенос и слои на широком и узком экране; высота строки не меняется от визуального переноса … всего 9 кейсов — запуск: test:full; снятие: вне пилота до cutover; 0011 после замены/дублирования в пилоте
- **test/browser/mobile-keyboard-layout.test.mjs** (0020 UI): шапка ниже, в одну строку, на обоих адресах; грубый указатель сохраняет зону нажатия … всего 5 кейсов — запуск: test:full; снятие: вне пилота до cutover; 0011 после замены/дублирования в пилоте
- **test/browser/drive-project-open.test.mjs** (0018 Drive): список показывает одноимённые файлы и открывает выбранный; невалидный файл не меняет черновик … всего 5 кейсов — запуск: test:full; снятие: 0018 Drive; снятие с файлом по задаче Drive, не пилот
- **test/browser/editor-entry.test.mjs** (страницы вне панели): прямое открытие сохраняет адрес, query, hash и ссылки; черновик размещения общий и не переписывается до показа … всего 5 кейсов — запуск: test:full; снятие: страница вне панели; 0011 после cutover на общий workbench entry
- **test/browser/event-page.test.mjs** (страницы вне панели): страница под /factorio-ide/ гоняет наследника в Worker; перезагрузка сбрасывает одноразовый маркер документа event-page … всего 26 кейсов — запуск: test:full; снятие: страница вне панели; 0011 после cutover на общий workbench entry

