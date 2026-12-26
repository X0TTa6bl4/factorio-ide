---
type: task
status: done
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, data/signal-catalog/2.1.24, test/unit/signal-catalog, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/check-coverage.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs, tools/signal-catalog, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18, tools/factorio-catalog/runtime-probe, test/browser/playwright-test-setup.mjs
parent: ../0000-catalog.md
predecessor: ../0003-task-_-search/0000-search.md
created: 2026-12-26
updated: 2026-12-26
---

# 0028/0004. Приёмка Catalog

## Контракт

После принятия задач 0001–0003 на одной версии выполнить итоговую проверку [эпика](../0000-catalog.md). Один неделимый результат — доказанный допуск текущего объёма. Новые продуктовые правки и написание ещё одного набора тестов сюда не входят. При дефекте вернуть конкретное несовпадение владельцу и после исправления повторить затронутые проверки на конечной версии.

## Повторная проверка 0001 до приёмки

Решение архитектора от 26.12.2026 после уточнения приоритета владельцем. Предыдущее указание об обязательной доработке Q07 и Q08 перед 0004 отменено. Обе находки перенесены [на период после запуска проекта](../../0041-epic-_-acceptance/0000-acceptance.md#после-запуска). Не расширять CP-10, CA-02–04 и не менять код ради этих дополнительных примеров в 0028. Повторную приёмку при изменении версии выполнять по действующей [постановке эпика](../0000-catalog.md) с исходными обязательными проверками. При обнаружении влияния на рабочие данные, реальный граф или штатное выполнение предъявить конкретное воспроизведение архитектору.

## Критерии приёмки

- [x] A1. Экземпляры независимы, целостность обоих профилей подтверждена. CP-01–CP-10, CS-01, CA-01–CA-04, RUN-F4.
- [x] A2. Разрешения, качество и состав Facts совпадают с подтверждёнными данными. CC-01–CC-08, CS-02–CS-03.
- [x] A3. Клиент получает корректный порядок, фильтрацию и страницы. CS-04–CS-10.
- [x] A4. Пройдены suite, architecture, registry, full и audit. Состав, версии, состояние дерева, покрытие и ограничения подтверждены.

## Проверка

Запустить последовательно из корня. В первом блоке первая команда — `suite`, вторая — `full`. Отдельно обязательны проверки `architecture` и `registry` ниже. В suite входят CP-00–CP-10, CC-00–CC-08, CS-00–CS-10. Итого 31 тест в трёх новых файлах. Сверх этого обязательны все проверки шести файлов регрессии исходного снимка. CA-01–CA-04 и RUN-F4 проверяются командами architecture, registry и full отдельно от suite. Проверить завершение каждого теста, без пропусков, отмен и подмены одинаковым количеством.

```sh
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/unit/signal-catalog/chooser-review.test.mjs --file test/unit/signal-catalog/contract.test.mjs --file test/unit/signal-catalog/errors.test.mjs --file test/unit/signal-catalog/format.test.mjs --file test/unit/signal-catalog/runtime-evidence.test.mjs --file test/unit/signal-catalog/snapshot.test.mjs
./dev/f-logic --timeout 1800 test:full
```

- [0001. Открыть один профиль и построить проверенные индексы](../0001-task-_-profile/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0002. Проверить допустимость сигнала и передать Facts](../0002-task-_-channels/0100-tests.md#обязательные-проверки-для-итогового-green)
- [0003. Подключить публичный Catalog и поиск по игровым группам](../0003-task-_-search/0100-tests.md#обязательные-проверки-для-итогового-green)

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

### Ручная проверка audit

1. A1. Сопоставить журнал двух чтений с профилем и версией. На повреждённой последней строке нет нового экземпляра, старый продолжает отвечать.
2. A2. Сравнить типы двух бочек и единственной допустимой плиты в индексе, поиске, validateSignal и Facts. Проверить отсутствие ложных нулей и отказ для rare в base.
3. A3. Сопоставить две соседние страницы с фиксированными ID и total до нарезки. Равное число строк с другим порядком должно выявляться.
4. Проверить отсутствие DOM, доступа к Worker и зависимостей от приложения. В 0028 заканчивается только сторона Catalog для K03. Сверить перечень исходников с отчётом c8, включая неисполненные ветви. Не засчитывать стенд за проверку в Worker.

В журнале audit зафиксировать снимок всех входов full, фактическое дерево, перечень выбранных файлов и имён, соответствие принятой версии всех задач и дать результат каждого пункта и источник наблюдения. Число проверок равно числу выполненных пунктов. Приложить команды, имена, фактические результаты и материалы ревью в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства). Для архитектурного решения предъявить проверенную версию и границы допуска.
