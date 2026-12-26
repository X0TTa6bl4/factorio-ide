---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/visual-scheme/scene.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/engine/circuit.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-scene.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0001/0100. TESTS — построить схему по принятому анализу

[Контракт и критерии](./0000-scene.md) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Тест-кейсы

Написать `test/contract/visual-scheme/scene.test.mjs`. Проверки на уровне contract через публичный вход. Для каждой строки завести один статический `test("ID", …)`. Для всех продуктовых сценариев первый обязательный GREEN на 0200. Все варианты строки обязательны. Контроль VS-00 проверяет чувствительность проверок на 0100 без рабочего экспорта.

| Критерий | Имя | Исходное состояние и действие | Наблюдаемый результат |
|---|---|---|---|
| C1 | `VS-01` | Открыть F, получить сцену до Play и разрешить оба конца r.a. | В Main ровно Src и Calc. r.a соединяет выход Src со входом Calc, g.b имеет выход Calc. Диапазоны ведут к разным вхождениям r.a. У Calc знак ×, чисел тика нет. |
| C1 | `VS-02` | На G зарегистрировать r.n1 в Bus, затем в Spare, снять у Bus и затем у Spare. | Число электрических сетей по стадиям 2, 1, 1, 1, 2. Наборы глобальных разделов по стадиям — пусто, Bus, Bus и Spare, Spare, пусто. У общей сети последовательно 3, 4, 3 подключения. ID общей сети один до разделения. Вклад двух источников на t0 проверяет Engine, итог 7. |
| C1 | `VS-03` | К G до объединения добавить в West зелёный одноимённый порт и обычный Constant без соединений. | Две локальные красные сети и одна зелёная имеют разные ID. Неподключённый блок есть в сцене и имеет источник объявления, выдуманной сети нет. |
| C2 | `VS-04` | Открыть S и отдельно пример с абстрактным родителем и конкретным наследником. Запросить привязки событий дважды. | Для S ровно три Constant и два события. Sender читает R, O, G и пишет O, Receiver читает O. У наследника один блок, абстрактного блока нет. Счётчики конструктора и main до Play равны нулю. |
| C2 | `VS-05` | Перед Calc вставить комментарий, принять анализ, затем передать старый адрес. Проверить также первый invalid и ошибку после valid. | При прежнем schemeId новый диапазон сдвинут, старый analysisId даёт stale. Сначала на ошибке только диагностика, после valid видна прежняя структура с признаком устаревания. Непроверенные переходы недоступны. |

## До реализации

**VS-00.** Сначала принять заведомо правильный пример, затем изменить в его копии только указанный признак. В корректной контрольной сцене F поменять только владельца красного входа на Src. Две сети и число портов сохраняются, проверка пары Calc и in должна отклонить сцену. Проверить конкретное расхождение. Тест не создаёт ожидаемый результат вместо продукта.

Добавить свой файл в [независимый список RUN-F4](../../../../test/fixtures/runner-acceptance/expected-cleaned-suite.mjs) и нужные проверки границы в [архитектурный набор](../../../../test/unit/architecture.test.mjs). Общие данные и помощники размещать в `test/fixtures/visual-scheme/`. До изменения продукта выполнить `regression` и `registry` из следующего раздела, снять исходный результат `architecture`. Для `cases` отдельно сохранить расхождение по каждому ещё отсутствующему эффекту. Уже работавший сценарий зафиксировать как регрессию. Отсутствующий экспорт загружать только в зависимом кейсе. Сбой загрузки или стенда не считать доказательством ожидаемого RED.

Команда `test-controls` выполняет ровно VS-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/visual-scheme/scene.test.mjs --name "VS-00"
```

## Итоговый GREEN

- `cases` — весь новый файл, ровно 6 имён. VS-00, VS-01, VS-02, VS-03, VS-04, VS-05.
- `regression` — целиком все 4 файлов второй команды, без исключения ранее принятых ID.
- `architecture` — полный контроль импортов с действующими точками входа.
- `registry` — ровно RUN-F4 со сверкой независимого перечня и журнала дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/contract/visual-scheme/scene.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/engine/circuit.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль VS-00 прошёл, обнаружил заданную ошибку и не подменил продукт.
- [ ] Для каждого ID записаны исход и фактический состав. Продуктовые файлы не менялись. Результаты шага в `media/0100/`.
