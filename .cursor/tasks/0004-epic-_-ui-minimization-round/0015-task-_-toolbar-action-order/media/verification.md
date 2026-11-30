# Проверка порядка пульта 0004/0015

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Playwright 1.56.1 только в Docker. Образцы каталога не менялись.

Из корня проекта:

```sh
docker run --rm --init --ipc=host -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/compact-toolbar.test.mjs test/browser/circuit-page.test.mjs

docker run --rm --init --ipc=host -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec --test-name-pattern "иконки отмены|агрегат и собственный|телефон открывает" \
  test/browser/configure-page.test.mjs test/browser/debugger-page.test.mjs test/browser/event-page.test.mjs
```

Обе команды завершились с кодом 0: 5 и 3 теста. Первый прогон до правки ширины левой группы дал код 1: на `pages/networks/` при 320 px строка действий не переносилась и выходила за край.

Проверено на `/`, `pages/configure/`, `pages/debugger/`, `pages/circuit/`, `pages/networks/` и `pages/event/` через префикс `/factorio-ide/`:

- Слева `#back` → `#play` → `#step`, где шаг назад есть. На контуре, сетях и событиях остаются только их действия.
- Справа `#reset` рядом с `#tick-value`; скорость стоит перед сбросом там, где она есть.
- Tab на редакторе: назад → запуск → шаг → скорость → сброс. Play/pause остаётся 40×40. «Сброс» возвращает тик к 0.
- Ширины 320, 327, 390, 768, 1440 и 1920 px: контролы не накладываются, тик не обрезается. Тексты 9, 999 и 9999 держат одну ширину; 10000 шире и сдвигает сброс и скорость влево, правый край тика остаётся у края пульта.
- Тот же набор ширин при `font-size: 200%` у `html` и 28 px у `body`: наложений и обрезки тика `10000` нет.

Обновлены `.cursor/docs/specs/editor.md`, `ui/README.md` и раздел «Запуск, пауза, шаг, назад и сброс» в `pages/docs/content.js`. Полоса сценария внутри редактора (`#event-reset`) не входит в `#toolbar` и не переносилась.
