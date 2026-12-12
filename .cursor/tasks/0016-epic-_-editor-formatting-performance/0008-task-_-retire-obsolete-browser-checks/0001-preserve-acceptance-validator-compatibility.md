---
type: fix-up
status: done
priority: high
created: 2026-12-12
updated: 2026-12-12
parent: ./0000-retire-obsolete-browser-checks.md
predecessor: ./0000-retire-obsolete-browser-checks.md
---

# Восстановить совместимость валидатора с комплектом 0324

Исполнитель — Composer 2.5. Прочитать [0008](0000-retire-obsolete-browser-checks.md) и [0311](../0006-task-_-editor-performance-acceptance/0311-verify-acceptance-artifact-revisions.md). Изменения ограничить валидатором и его тестами. Для воспроизведения применить `ci-failure-fix`.

## До правки

1. Запустить существующий CLI в Docker из корня проекта на [реальном манифесте 0324](../0006-task-_-editor-performance-acceptance/media/0324-acceptance-manifest.json). Записать команду, сообщение и exit. На `d15b2f8` он выдавал exit 1 из-за требования зелёного `test:full`, хотя тот же манифест на `501b4fe` проходил.
2. Добавить регрессионный unit-тест с `captureId`, записями захвата и допустимым базовым падением. Сохранить красный исходный результат. Для реального 0324 использовать оригинальные манифест, записи и логи.

## Правка и проверка

1. Вернуть `captureId` его роль идентификатора захвата. Наличие идентификатора должно требовать действующие записи команд и их проверку. Допуск `test:full` определяется прежней сверкой базовых сценариев и причин по `407ed8b`. Сохранить проверки SHA, сводки, логов, фактических кодов выхода и хешей записей. Сохранить данные старой фазы таймаута perform/render, включая `frozenWaitBlock` и `frozenStackLine`.
2. В Docker прогнать `test/unit/editor/acceptance-bundle-verify.test.mjs`. Проверить допустимый базовый сбой с `captureId`, чужой сценарий, несовпадение фазы таймаута, подмену SHA или записи, несовпадение лога и кода выхода. Повторить запуск CLI на неизменённом 0324 и получить exit 0.
3. В результате задачи указать проверенные файлы, команды, фактические коды выхода и счётчики целевых тестов. Для закрытия достаточно целевых проверок и ревью изменений. Коммит, отдельный checkout, дополнительный режим CLI, новый комплект артефактов и повтор полного профиля, стендов или `test:full` в этот fix-up не входят.

## Результат (коммит `0cba271` на ветке `codex/editor-formatting-performance`)

### До правки (Docker, `d15b2f8`)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs \
  .cursor/tasks/0016-epic-_-editor-formatting-performance/0006-task-_-editor-performance-acceptance/media/0324-acceptance-manifest.json
```

→ `commands.testFull: итоговая приёмка требует зелёный test:full (exit 0)`, **exit 1**.

### После правки

Те же команды на неизменённом `0324-acceptance-manifest.json` → `acceptance-bundle: ok (8c57e27…)`, **exit 0**.

Unit (Docker):

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/unit/editor/acceptance-bundle-verify.test.mjs
```

→ **31/31**, exit **0** (добавлены регрессии: комплект с `captureId` + 7 падений, реальный 0324).

Изменённые модули: `acceptance-baseline.mjs`, `verify-acceptance-bundle.mjs`, `acceptance-bundle-verify.test.mjs`.

## Критерии готовности

- [x] Подтверждён переход реального 0324 с exit 1 на exit 0 при неизменных артефактах.
- [x] Целевые unit зелёные. Базовые падения сверяются по конкретному сценарию и причине, а подменённый или несогласованный комплект отклоняется.
