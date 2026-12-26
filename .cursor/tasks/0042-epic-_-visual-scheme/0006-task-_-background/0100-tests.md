---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/visual-scheme/background.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/application/analysis.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-background.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0006/0100. TESTS — выполнять геометрию в фоне и отбрасывать устаревшие ответы

[Контракт и критерии](./0000-background.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/integration/visual-scheme/background.test.mjs`. Интеграция с реальными исполнителями в Chromium в режимах atomic и cooperative. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VB-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VB-01` | Открыть F через Workspace. Запросить видимую область и сдвиг Calc. Принимать результаты после подтверждения Worker и публикации владельцем. | В каждом режиме зарегистрирован запуск геометрии в Worker и ноль её запусков на главном потоке. Получатель видит позицию Calc и подключённые ветви из одного результата. |
| C1 | `VB-02` | Удержать ответ A для исходного расположения. Применить B после перемещения. Доставить A. Повторить отдельно при смене области, analysisId и после открытия того же UUID в новой сессии. Отдельно задержать ответ A со сценой после вставки блока, отменить вставку в тексте, подтвердить исходный состав, выполнить перенос B и доставить A. | До и после подтверждённой доставки A остаётся B. Позиция, провода, выбор и последняя запись не откатываются. В последнем случае вставленного блока нет, перенос по-прежнему отменяется одним действием. |
| C1 | `VB-03` | Передать ввод в момент 0 и через 700 мс, подтвердить базу. Запросить масштаб и дождаться срока анализа. | Текст виден немедленно, до 1699 мс после первого ввода полных анализов ноль, в 1700 мс один для последнего текста на управляемых часах. Масштаб не перезапустил анализ. |
| C2 | `VB-04` | Дождаться начала расчёта, отменить его и повторить. Отдельно потерять Worker до результата и доставить ответ старой эпохи после восстановления. | Нет частичных записей. Результат повтора принят ровно один раз с новым requestId. После восстановления сменился epoch. Старый ответ отвергнут, один действующий исполнитель роли. |
| C2 | `VB-05` | После загрузки F выполнить Step, Back, повторить тот же запрос геометрии и закрыть вид во время следующего запроса. | Для тиков нет расчётов раскладки и трасс. Результат закрытого вида не применяется. При повторном открытии получена одна актуальная сцена без повторной подписки. |

## До реализации

**VB-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. Подать проверке последовательность A→B→запоздалый A с корректным последним статусом, но геометрией A. Проверка координаты у потребителя обязана отклонить результат. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture`. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VB-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/visual-scheme/background.test.mjs --name "VB-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 6 имён. VB-00, VB-01, VB-02, VB-03, VB-04, VB-05.
- `regression` — целиком все 10 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/visual-scheme/background.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/integration/visual-scheme/persistence.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/application/analysis.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VB-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
