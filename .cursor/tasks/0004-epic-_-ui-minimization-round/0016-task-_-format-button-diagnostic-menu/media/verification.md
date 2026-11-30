# Проверка форматирования и меню диагностики 0004/0016

Дата: 2026-11-24. Образ `f-logic-dev:1.56.1`, Node.js 22 и Playwright 1.56.1 только в Docker. Каталог сообщений 0021 и канонический форматтер 0024 не менялись: кнопка вызывает уже существующий `editor.format`, список показывает уже посчитанные замечания.

Из корня проекта, код 0:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/editor/editor-status.test.mjs test/unit/docs/guide-samples.test.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "кнопка форматирования и меню|иконки отмены|статус собирает|ошибка открывает место|ошибка запуска|инспектор справа|номера строк|подсказка форматирования|форматирование, Tab и история|компактное форматирование" \
  test/browser/configure-page.test.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "сквозной сценарий workbench" \
  test/browser/minimization-acceptance-round2.test.mjs

docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  --test-name-pattern "редактор: пульт, складки, диагностика" \
  test/browser/minimization-acceptance.test.mjs
```

Итог: 4 unit, 10 тестов `configure-page`, сквозной сценарий 0013 и приёмочный редактор волны 1. Все четыре команды завершились с кодом 0.

Проверено на `/` и `pages/configure/` через `/factorio-ide/`:

- `#format` стоит в `.fl-work-edit` левее `#undo`, 32×32, tooltip платформы ⌥⌘L или Ctrl+Alt+L. Клик и хоткей дают один и тот же текст. Отмена возвращает прежний текст и выделение `return`, повтор возвращает форматирование. Незаконченный `Arithmetic({ red_input:` остаётся как был и не занимает лишний шаг истории.
- На представлении «События» `#format` выключена. Ctrl+Alt+L в поле сценария не меняет ни JavaScript, ни текст схемы.
- Без ошибок треугольника нет, статус «Код проверен». Одна ошибка показывает треугольник и `1`; клик по треугольнику и по строке открывает список. Несколько ошибок открываются так же. «К месту» выделяет `blue_1`. Пока текст поля разошёлся с принятым, старый переход выделение не двигает. После исправления ссылок нет.
- Остановка «Деление на ноль» без номера строки и без «К месту». Escape возвращает фокус на `#status-list`. `transition-duration` панели содержит `0.18s`. На 320 px длинная строка переносится, документ не шире окна. В статусе нет подсказки Tab/Enter.
