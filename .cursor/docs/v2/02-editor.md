# Редактор и анализ V1

[К реестру](README.md) · Основной редактор (V1 `2dea0f6:pages/configure/page.js`) · Редактор событий (V1 `2dea0f6:pages/event/session-ui.js`)

У основного редактора два адреса — `/` и `/pages/configure/`. На `/pages/project/` открыт другой инструмент для структурированных файлов схем.

| ID | Функция | Доступность | Действие → результат | Ограничения / фактические опоры |
|---|---|---|---|---|
| EDT-01 | Грамматика конфигурации | UI: корень, `pages/configure`; API: `parseConfiguration` | Объявления устройств, констант и групп, массивы и вложенные поля → дерево разбора и ошибки без исполнения текста как JS | грамматика (V1 `2dea0f6:src/config-grammar.js`), блоки (V1 `2dea0f6:src/config-blocks.js`); тесты грамматики (V1 `2dea0f6:test/unit/editor/configuration-editor.test.mjs`), границ блоков (V1 `2dea0f6:test/unit/editor/config-blocks.test.mjs`) |
| EDT-02 | Семантическая проверка и сборка | Основной редактор; API: `checkConfiguration`, editor `diagnostics`, `canLaunch` | Текст + профиль → проверки схемы, ссылок, значений и совместимости, подготовленная модель | проверки (V1 `2dea0f6:src/config-check.js`), схема (V1 `2dea0f6:src/config-schema.js`); тесты типов (V1 `2dea0f6:test/unit/editor/config-types.test.mjs`), структуры (V1 `2dea0f6:test/unit/editor/config-structure.test.mjs`) |
| EDT-03 | Форматирование и структурные правки | UI: редактор; API: format/replace в configuration editor | Текст и выбор → форматированный текст/правка с сохранением позиции | редактор (V1 `2dea0f6:src/config-editor.js`), форматтер (V1 `2dea0f6:src/config-format.js`); тесты формата (V1 `2dea0f6:test/unit/editor/config-format.test.mjs`), схемы (V1 `2dea0f6:test/unit/editor/single-scheme-format.test.mjs`) |
| EDT-04 | Подсказки полей и значений | UI: caret completion в конфигурации; API: `completionContext`, insertion helpers | Каретка и контекст → поля, пути, операции, сети или сигналы. Выбор учитывает недавнее использование (MRU). Ввод без учёта регистра приводит к вставке с правильным регистром | сортировка (V1 `2dea0f6:src/config-editor.js`), клавиатура и касание (V1 `2dea0f6:test/browser/case-completion.test.mjs`), completion (V1 `2dea0f6:src/config-completion.js`), каталоги и контекст проверки (V1 `2dea0f6:src/config-check.js`), тесты (V1 `2dea0f6:test/unit/editor/inline-completion.test.mjs`) |
| EDT-05 | Индексы схемы и комбинаторов | UI: используются редактором/панелью сетей; API: `editor.index()`, `indexCombinators` | Текущая схема → список сетей и устройств. Номера блоков при запуске показываются отдельно от текста | редактор (V1 `2dea0f6:src/config-editor.js`), индекс комбинаторов (V1 `2dea0f6:src/combinator-index.js`); тест (V1 `2dea0f6:test/unit/project/combinator-index.test.mjs`) |
| EDT-06 | Диагностики с привязкой к тексту | UI: список, статус, подсветка; API: диагностики с диапазоном, полем, revision | Проверка → сообщения, связанные поля и диапазоны; устаревшие привязки отсеиваются | проверки (V1 `2dea0f6:src/config-check.js`), отрисовка кода (V1 `2dea0f6:pages/code-paint.js`), страница (V1 `2dea0f6:pages/configure/page.js`); тесты сообщений (V1 `2dea0f6:test/unit/editor/diagnostic-messages.test.mjs`), paint (V1 `2dea0f6:test/unit/editor/code-paint.test.mjs`), revision (V1 `2dea0f6:test/browser/editor-revision.test.mjs`) |
| EDT-07 | Фоновый анализ | Основной редактор; API: `createConfigAnalysisHost` | Пауза ввода 1 с → анализ связей для текущей ревизии. При следующей правке ожидающий таймер переносится, устаревшие результаты проверяются перед применением | host (V1 `2dea0f6:src/config-analysis-host.js`), Worker (V1 `2dea0f6:src/config-analysis-worker.js`), bridge (V1 `2dea0f6:src/modules/analysis-editor-bridge/application/index.mjs`); тесты (V1 `2dea0f6:test/integration/analysis-worker.test.mjs`), browser (V1 `2dea0f6:test/browser/background-project-analysis.test.mjs`) |
| EDT-08 | Инкрементальный разбор и переиспользование | UI/API: внутренний путь редактора | Текстовая правка → повторное использование подходящих токенов/проверок и диапазонов | инкрементальность (V1 `2dea0f6:src/config-incremental.js`), редактор (V1 `2dea0f6:src/config-editor.js`); тесты (V1 `2dea0f6:test/unit/editor/config-incremental.test.mjs`), reuse (V1 `2dea0f6:test/unit/editor/analysis-reuse.test.mjs`) |
| EDT-09 | Горячие клавиши и ввод | UI: редакторы кода и событий | Ввод, парные скобки, форматирование/навигация, Tab completion → правки с обновлённой кареткой | UI configure (V1 `2dea0f6:pages/configure/page.js`), UI event (V1 `2dea0f6:pages/event/session-ui.js`), event editing (V1 `2dea0f6:src/event-editing.js`); browser-тесты (V1 `2dea0f6:test/browser/editor-input-ui-updates.test.mjs`), keyboard (V1 `2dea0f6:test/browser/mobile-keyboard-layout.test.mjs`) |
| EDT-10 | Редактирование Event-блоков | UI: представление «События» проекта; API: declarations/editing/format | Текст объявлений блоков → проверка деклараций, форматирование, подсказки аргументов, связывание настроек | редактирование (V1 `2dea0f6:src/event-editing.js`), объявления (V1 `2dea0f6:src/event-declarations.js`), подсказки (V1 `2dea0f6:src/event-complete.js`), UI (V1 `2dea0f6:pages/configure/page.js`); тесты (V1 `2dea0f6:test/unit/editor/event-editing.test.mjs`), UI (V1 `2dea0f6:test/browser/events-editor-ui.test.mjs`) |
| EDT-11 | Сценарный JS и диагностика | Вкладка «События» и отдельная страница `/pages/event/` | Сценарный JavaScript → разбор, сообщения об ошибках и выполнение в отдельном Worker | сессия (V1 `2dea0f6:src/event-script.js`), UI (V1 `2dea0f6:pages/event/session-ui.js`); тесты (V1 `2dea0f6:test/unit/runtime/event-script.test.mjs`), страница (V1 `2dea0f6:test/browser/event-page.test.mjs`) |
| EDT-12 | Draft, revision и история правок | UI: основной редактор проекта; API: editor replace/undo/redo и draft store | Правка → revision, undo/redo и сохранение черновика браузера | редактор (V1 `2dea0f6:src/config-editor.js`), хранилище (V1 `2dea0f6:src/draft-store.js`), UI-мост (V1 `2dea0f6:pages/configure/draft-save-bridge.js`); тесты (V1 `2dea0f6:test/unit/editor/draft-store.test.mjs`), revision (V1 `2dea0f6:test/unit/editor/revision-profile.test.mjs`) |

## Действия в редакторе

- Подсказки (V1 `2dea0f6:pages/caret-complete.js`) вызываются вручную через Ctrl/⌘ + пробел. Стрелки и Home/End меняют выделение, Enter принимает вариант, Esc закрывает список. Tab зависит от редактора и контекста, возможна вставка табуляции.
- Форматирование (V1 `2dea0f6:pages/editor-keys.js`) доступно по Ctrl + Alt + L, на macOS по ⌘ + Option + L. Для отмены в основном редакторе (V1 `2dea0f6:pages/configure/page.js`) используется Ctrl/⌘ + Z, для повтора добавляется Shift. Вне macOS также предусмотрен Ctrl + Y. Обработчики учитывают ввод через IME.
- При открытом списке замечаний стрелки и Home/End перемещают выбор, Enter переводит к месту ошибки. Набор замечаний и привязка к диапазону зависят от текущего текста.
- В [сценариях](04-projects.md) действуют отдельные правила привязки сетей и адресов событий. Резервная запись текста и восстановление описаны в [хранении](05-persistence.md).

## Расхождения и границы

- Спека редактора описывает широкий и детальный UX диагностики, но эта инвентаризация не подтверждает каждый частный сценарий. Покрытие выборочно, см. тесты в строках таблицы; тесты не запускались.
- Фоновый анализ разнесён между host, Worker, контроллером и bridge. Нельзя считать любой анализ асинхронным: некоторые API проверки и fallback-пути выполняются в основном потоке.
- Синтаксис сценариев и конфигурации различается: конфигурация использует ограниченную грамматику; свободный JS сценариев выполняется отдельной подсистемой.

## Непроверенное

- Полнота соответствия каждого обещанного в спеке редактора (V1 `2dea0f6:.cursor/docs/specs/editor.md`) поведения подсветки, навигации и восстановления каретки.
- Покрытие всех клавиатурных сочетаний по браузерам/платформам и актуальность заявленных браузерных бюджетов.
- Полная карта всех потребителей индекса и всех типов диагностики в каждом представлении.

## Планы / связанные требования

- Спецификация редактора (V1 `2dea0f6:.cursor/docs/specs/editor.md`) — контракт диагностики, подсказок и анализа.
- Спецификация API (V1 `2dea0f6:.cursor/docs/specs/api.md`) — формы объектов и ссылки в конфигурации.
- Событийный комбинатор (V1 `2dea0f6:.cursor/docs/specs/event-combinator.md`) — контракт Event-модели.
- Снимок редактора (V1 `2dea0f6:.cursor/docs/specs/workbench-project.md`) — хранение схемы, сценария и книги настроек.
