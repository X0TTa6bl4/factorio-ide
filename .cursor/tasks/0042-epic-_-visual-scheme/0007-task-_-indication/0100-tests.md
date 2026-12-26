---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/visual-scheme/indication.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-indication.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0007/0100. TESTS — показывать собственный выход и свойства на выбранном тике

[Контракт и критерии](./0000-indication.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/integration/visual-scheme/indication.test.mjs`. Интеграция с реальными исполнителями в Chromium в режимах atomic и cooperative. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VIT-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VIT-01` | Открыть F, сделать два Step, Back, повторить Step и Reset. Отдельно включить пустой Constant и отключить заполненный. | Calc до старта погашен, t1 B=20 и вспышка, t2 B=20 без неё. Back на t1 снова показывает вспышку. Reset убирает показания. У Constant лампочка определяется только enabled. |
| C1 | `VIT-02` | Для Arithmetic, Decider и Selector подать от события входную последовательность 0, 2, 2, 3, 0 по каналу A. У Decider использовать копирование A при A>0, у Selector выбор первого из одного канала, у Arithmetic умножение на 1. | На t+1 для входов t проверить значения выхода 0, 2, 2, 3, 0 и признаки 0, 1, 0, 1, 1. Смена только канала с A на B при той же величине у Selector тоже даёт вспышку. |
| C1 | `VIT-03` | Два Arithmetic копируют независимые входы в общий канал. Пары на последовательных тиках +12/−12, +14/−14, +14/−12. | Суммы 0,0,2. При переходе к паре +14 и −14 изменились оба источника, на следующем только второй. Контроль по getDeviceState и вкладам. |
| C2 | `VIT-04` | В Play на F получить отдельные кадры t1 и t2. С новой базы показать сразу t4 после вычисления t1–t4 и поставить на паузу. В отдельном прогоне VIT-02 показать одним кадром три выхода 2, 2, 3. | У Calc при B=20 на t1 лампочка горит, на t2 погашена. На t4 до и после паузы погашена. В последнем прогоне горит из-за перехода 2 → 3 на последнем тике. UI не воспроизводит промежуточные кадры и не запрашивает дополнительных шагов Engine. |
| C2 | `VIT-05` | В S сопоставить два шага и Back. Отдельно создать конкретного наследника с унаследованным полем и полями 0, false, null, unset. | На t1 Sender.n=1, Receiver.seen=0, O содержит 11. На t2 n=2, seen=11. После Back значения t1. Поля не смешаны, unset отдельно от null. Чтение не меняет число вызовов main. |
| C2 | `VIT-06` | Задержать пакет t2, выполнить Reset и новый запуск, доставить пакет. Отдельно получить ошибку выполнения после успешного тика. | Новый runId не принимает прежний t2. Ошибка оставляет последний завершённый тик, без значений и вспышек незавершённого шага. При invalid анализе показания скрыты. |

## До реализации

**VIT-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. У двух источников заменить только отметки изменения их выхода результатом сравнения суммы. Для пары +12/−12 и +14/−14 сумма верна, проверка двух индикаторов обязана упасть. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture`. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VIT-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/visual-scheme/indication.test.mjs --name "VIT-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 7 имён. VIT-00, VIT-01, VIT-02, VIT-03, VIT-04, VIT-05, VIT-06.
- `regression` — целиком все 15 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/visual-scheme/indication.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/visual-scheme/scene.test.mjs --file test/module/visual-scheme/grid.test.mjs --file test/module/visual-scheme/wires.test.mjs --file test/module/visual-scheme/placement.test.mjs --file test/integration/visual-scheme/persistence.test.mjs --file test/integration/visual-scheme/background.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VIT-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
