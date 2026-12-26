---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/engine/event-program.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs, src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
parent: ./0000-event-program.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить Program и привязки Event в Circuit

[Контракт](./0000-event-program.md) · [Исполнение и наблюдение](../0000-engine-events.md#стенд-и-наблюдения) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать `test/module/engine/event-program.test.mjs` (модуль, Node). Каждое имя в таблице регистрировать отдельным статическим test. Все перечисленные варианты обязательны. Профиль данных по умолчанию base из реального Catalog. При повреждении менять одно условие в исходно успешной копии.

### Станция для положительного контроля

В test/fixtures/engine-events/station.mjs подготовить именованный stationScenario. Возвращать свежую Definition с UUID и каналами из [E02](../../0029-epic-_-engine-circuit/0000-engine-circuit.md#контрольная-схема), фактическими profile и version. Сети R/red, O/red, G/green. Три Constant src, anchor, green выдают соответственно A=10 на R, пустой список на O, C=3 на G, input=[], enabled=true. Затем устройства Event sender и receiver с entry Sender и Receiver. Встроенных операций у Event нет.

Program version=1. Один модуль раздела s с подготовленным кодом обоих экземпляров и map из generated и original. В original сохранить sectionId=s, kind=events, documentRevision=7 и точный полуинтервал UTF-16 исходной команды. В entries устройства в порядке Definition. У sender публичное n=0, peers=[{path:"S.Receiver",deviceId:"receiver"}], пути r.storage→R/in, r.output→O/in,out, g.control→G/in, input=[R,O,G], output=[O]. У receiver только r.output→O/in, input=[O], output=[], публичное seen=0 и peer S.Sender→sender. Остальные коллекции задавать явно. На каждом t sender увеличивает n, читает O, G и R, сохраняет наблюдаемые A(O), C(G), A(R) в собственных полях и записывает на O сигнал A равным A(R)+1. На t=4 отправляет receiver тип sample и data={value:10} из R. Receiver записывает в seen прочитанный A(O), сохраняет наблюдения почты. Точное поведение проверяется в EV-01 и EV-07.

### Матрица проверок

Для каждого отказа сверить Result, путь JSON Pointer нарушенного поля, отсутствие нового Circuit и сохранение исходного getConnections("O") ранее собранной версии. Тесту запрещено исправлять вход перед сборкой или дописывать отсутствующие поля ответа.

| Критерий | Имя | Вход и действие | Ожидание к 0200 |
|---|---|---|---|
| C1 | `EP-01` | Взять оба реальных профиля, вызвать getCombinatorTypes, getOperations("event"), getSchema("event"), собрать станцию | Ровно constant, arithmetic, decider, selector, event без дублей. У event нет операций, схема содержит обязательные id, input, output и entry, нет периодичности. В getCombinator("sender") тип event и исходные порты. |
| C1 | `EP-02` | Собрать станцию, дважды запросить связи. Затем вызвать createSimulation без executor. Повторить E02 без событий | Конструкторов и main при сборке и чтении 0, запуска станции нет, not-ready. E02 публикует 10,20,5 после одного шага. |
| C1 | `EP-03` | Удалить program, удалить entry, добавить everyTick в устройство, trusted в program, timeoutMs в модуль, заменить code числом или version значением 2 | Неподдержанная версия даёт unsupported-version у /program/version, остальные по одному invalid-input. Строка кода не доказывает её доверенное происхождение. |
| C2 | `EP-04` | Удалить запись Sender, заменить её deviceId неизвестным ID, повторить запись, добавить невостребованную запись на src, поменять только ссылку на модуль s→missing | Отсутствующая запись, неизвестный ID или раздел дают unknown-id, повтор пары duplicate-id, ссылка на обычное устройство invalid-input. |
| C2 | `EP-05` | Вызвать getConnections по R, O, G. Затем продублировать O в input sender, убрать G из input или оставить у O только out в привязке | У R в порядке src/out и sender/in, у O anchor/out, sender/[in,out], receiver/in, у G green/out и sender/in. Несколько разных красных входов Event допустимы. Каждый дефект даёт invalid-input. |
| C2 | `EP-06` | В отдельных копиях удалить anchor, поменять r.storage на g.storage, направление in на read, r.output на повтор r.storage или R на unknown в привязке | Оставшаяся только у событий O не создаётся. Нет регистрации, неверный цвет или направление дают invalid-input, повтор пути duplicate-id, отсутствующая сеть unknown-id. |
| C2 | `EP-07` | По одному заменить ID адресата на missing либо src, повторить S.Receiver или добавить второй peer с тем же path и иным существующим Event | Неизвестный адресат unknown-id, адресация обычного устройства invalid-input, неуникальный путь duplicate-id. |
| C2 | `EP-08` | Подставить пустую строку в publicFields, повторить n, подставить пустой path peer, добавить неизвестное поле в запись networks, удалить peers | Повтор даёт duplicate-id, остальные invalid-input. Принята исходная запись с единственным n. |
| C3 | `EP-09` | В generated передать [0,code.length), затем to=length+1, from>to, отрицательный from, границу внутри пары UTF-16 в комментарии к подготовленному модулю. В original отдельно указать documentRevision=−1, kind=configuration | Полный корректный диапазон принят. Все искажения invalid-input. Фактическую длину оригинала проверяет поставщик при подготовке, текст документа Engine не получает. |
| C3 | `EP-10` | После сборки попытаться заменить output sender, directions, peers, code, map во входе и данные прочитанной топологии | Новое чтение даёт исходные привязки O и исходный entry. Повторить с мутацией прежнего входа до старта через настоящий порт в EV-01 и EV-07, там проверить код и адрес по результату. |

## До реализации

Для `EP-00` открыть Catalog для base и space-age, проверить наличие A и C и реальный результат E02 10,20,5. Сверить станцию по явным ID и таблице портов без нового валидатора. Загрузку ещё отсутствующих реализаций отложить до соответствующего test.

До изменения ожиданий получить исходный DC-08. Затем в том же test сохранить все четыре проверки устройств и расширить перечень до пяти, добавить Event по EP-01, отказ без entry и отказ запуска без executor по EP-02. Проверить отдельно корректную станцию с программой. Выполнить одну и ту же точечную команду дважды до реализации. Сначала сохранить исходный PASS четырёх типов. После изменения теста получить RED на перечне из четырёх вместо пяти. Оба результата приложить отдельно. В итоговом regression нужен уже новый DC-08.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/engine/decider.test.mjs --name DC-08
```

Добавить `test/module/engine/event-program.test.mjs` в отсортированный EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`, не менять состав остальных путей. Старый список без него должен обнаружить расхождение. Проверить `test-controls` следующей командой, обязателен один завершённый EP-00.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/event-program.test.mjs --name EP-00
```

Запустить cases и regression ниже до правки продукта. В `media/0100/` сохранить исходы по ID и варианты, поведенческий RED отдельно от отсутствующего входа или сбоя стенда. До появления кода через те же утверждения сравнить вручную подготовленные правильный и повреждённый результаты каждого сценария. Ошибка импорта, ложный успех без эффекта или пустая выборка не засчитываются.

## Обязательные проверки для итогового GREEN

- `cases` — весь новый файл, 11 имён. EP-00, EP-01, EP-02, EP-03, EP-04, EP-05, EP-06, EP-07, EP-08, EP-09, EP-10.
- `regression` — целиком 16 файлов в следующей команде, все контроли и случаи по принятым планам 0028–0031, включая уточнённый DC-08.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/event-program.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs
```

- `architecture` — файл целиком с контролями CA-01–CA-04, WA-01–WA-03 и реальным деревом src.
- `registry` — ровно RUN-F4 с независимым перечнем и малым реальным запуском. Все вложенные части обязательны.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] EP-00 пройден, по всем ID есть исходная проверка или контрпример с точным несоответствием. Продуктовый код не затронут.
- [ ] Для каждого критерия заданы проверяемый эффект, запрет и команда. Состав итоговой регрессии включает все предыдущие границы.
