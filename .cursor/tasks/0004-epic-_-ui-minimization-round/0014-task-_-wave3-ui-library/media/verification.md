# Проверка библиотечных образцов 0004/0014

Дата: 2026-11-24. Образ `f-logic-ui-check:1.56.1`, Playwright 1.56.1 и axe-core 4.10.3 только в Docker. Рабочие страницы приложения не менялись.

Из корня проекта, каталог артефактов `/tmp/f-logic-wave3-artifacts`:

```sh
docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v /tmp/f-logic-wave3-artifacts:/artifacts f-logic-ui-check:1.56.1 node ui/tests/compact.mjs
docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v /tmp/f-logic-wave3-artifacts:/artifacts f-logic-ui-check:1.56.1 node ui/tests/check.mjs
```

Обе команды завершились с кодом 0.

- `ui/tests/compact.mjs`: прежняя матрица 42 сочетаний Chromium/Firefox/WebKit × `/ui/` и `/factorio-ide/ui/` × 320/390/768/900/901/1440/1920. Дополнительно в том же прогоне проверены образцы волны 3: порядок кнопок, резерв тика 0/9999 и рост до 10000, отсутствие наложений на 320/327/390/1440, кнопка форматирования левее undo и её Tab, выключение на представлении «События», состояния диагностики 0/1/3 и открытый список, Enter/Escape, play/pause, шапка docs в одну строку, меню «В редактор» без пунктов «Документация» и «Очистить проект», крестик разделов с клавиатуры, `transition-duration: 0s` при `prefers-reduced-motion: reduce`. Итог скрипта: `PASS: 42 viewport/path/browser combinations...`.
- `ui/tests/check.mjs`: каталог и `workspace.html`, корень и `/factorio-ide/`, ширины 320–1920, клавиатура, 200% текста, Firefox/WebKit, axe без нарушений. Вывод: `UI checks passed`.

Снимки в этом каталоге: `wave3-toolbar-320.png`, `wave3-toolbar-1440.png`, `wave3-diagnostics-320.png`, `wave3-diagnostics-1440.png`, `wave3-docs-327.png`, `wave3-docs-390.png`, `wave3-docs-1440.png`. На узком и широком кадре пульт держит ряд «назад → play/pause → шаг» и правую группу «скорость → сброс → тик»; 9999 остаётся в зарезервированной ширине, 10000 читается целиком. Диагностика показывает успех без треугольника, одну ошибку, три ошибки и открытый список. Шапка образца документации — одна строка с меню.

Обновлены `ui/README.md` и абзац библиотеки в `.cursor/docs/specs/editor.md`. Пользовательское руководство не менялось: рабочие экраны ещё на прежней раскладке, её подключают задачи 0015, 0016 и 0018.
