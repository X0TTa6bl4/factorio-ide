# Проверка шапки и навигации документации 0004/0018

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Playwright только в Docker. Игровая семантика не менялась.

Из корня проекта, код 0:

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/docs/guide-samples.test.mjs \
  test/browser/docs-page.test.mjs \
  test/browser/topbar-menu.test.mjs
```

Итог: 14 тестов, 0 падений, `duration_ms` 11578. В прогоне: переход в руководство с восьми рабочих экранов на `/` и `/factorio-ide/`, якоря и история, мобильная панель и копирование, однострочная шапка 320/327/390, меню «В редактор», крестик мышью, Enter, Space и касанием, возврат черновика `keep-draft`, меню девяти адресов, очистка на рабочих страницах.

Отдельно, код 0:

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "раскладка, gutter, меню" \
  test/browser/minimization-acceptance-round2.test.mjs
```

Итог: тест «раскладка, gutter, меню, масштаб и указатели» пройден, `duration_ms` 5389. Для `pages/docs/` ссылка меню ожидается на `/index.html`, на рабочих страницах — по-прежнему на руководство.

Снимки: `docs-header-327.png`, `docs-dialog-390.png`.
