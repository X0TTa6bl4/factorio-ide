---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-decider.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Условия Decider и обе ветви выходов

[Контракт](./0000-decider.md) · [Правила эпика](../0000-engine-devices.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/decider.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Если не указано иное, input=[R] или [R,G] при наличии G, output=[O]. Исходное условие A из red GT 2. При успехе whenTrue пишет C=7, при неуспехе whenFalse C=−1. Оба массива заданы. Цифры 1 и 0 в маске ниже означают выбор этих ветвей, не количество на выходе. Проверять на первом тике.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `DC-01` | Три независимых входа A=1,2,3 | Для каждого проверить GT, LT, EQ, GTE, LTE, NEQ | По тройкам ожидаемые маски 001,100,010,011,110,101. getOperations("decider") содержит ровно эти шесть сравнений. |
| C1 | `DC-02` | A=3, B=1. Проверки A>2 OR B>2 AND B=2, затем A<2 OR B>2 AND B=2 | Сравнить на t1, отдельно задать whenFalse=[] во втором варианте | Приоритет AND даёт C=7 и −1. Пустая ложная ветвь не даёт строки. |
| C2 | `DC-03` | A=3 на R и B=9 на G. Истинная ветвь копирует B из green в O | Сравнить с копированием B из red. Отдельно A EQ B при чтении B из green | В первом случае B=9, во втором выход пуст. При сравнении 3=9 включается ложная ветвь. |
| C2 | `DC-04` | R пустая, затем A=3 и B=−1 | Проверить everything GT 0 и anything GT 0. На пустой R проверить обычное A EQ 0. На непустой обе маски red, проверить everything GT B, anything EQ B и each EQ B с копированием each и whenFalse=[] | Пустая сеть даёт соответственно 7,−1,7. На непустой сети получаем −1 и 7. С правым B соответственно C=7, C=−1 и только B=−1. |
| C2 | `DC-05` | A=3 и B=−1. Условие each GT 0, в первых двух случаях whenFalse=[] | Проверить выход {signal:"each",source:["red"]}, затем {signal:"each",constant:5}. У второго варианта включить whenFalse=[{signal:"each",source:["red"]}]. Наконец обычное истинное условие и выход everything с копированием | В первом случае только A=3, во втором только A=5. При двух ветвях одновременно A=5,B=−1. Последняя конфигурация даёт A=3 и B=−1. |
| C3 | `DC-06` | Убрать условия, добавить logic первому, убрать logic у второго, объединить each с OR, задать одновременно constant и source в выходе, метасигнал справа, константу слева, выход each без each в условиях, выход everything при each | Проверить по одной замене | Каждый вариант даёт invalid-input при сборке без замены ранее созданного Circuit. |
| C3 | `DC-07` | На непустом входе с A=3 истинная ветвь копирует anything. Отдельно пустой набор при обычном A EQ 0 | Сравнить результаты шага, затем по одному собрать смешанные each и anything в условиях, два выхода C в одной ветви, each по red с копированием each из green при наличии G, копирование обычного канала при each | Непустой спорный выбор даёт unsupported-case с сохранением t0. Пустой выход не выбирает канал. Каждая из четырёх форм даёт unsupported-case при сборке. |
| C3 | `DC-08` | До Selector доступны Constant, Arithmetic, Decider. Для каждого нормализованный корректный экземпляр и копия без обязательного поля | Сопоставить getCombinatorTypes, getSchema, getOperations и createCircuit | Список ровно constant, arithmetic, decider. Описания содержат фактические поля, обязательность и операции, удаление обязательного поля даёт invalid-input. В 0004 добавить selector, в 0032 event вместе с приёмкой Program. |

## До реализации

Контроль `DC-00` работает на принятой базе. На t1 через уже работающий SUM опубликовать A=1 из пустого зарегистрированного входа плюс 1. Независимо убедиться, что getOperations("arithmetic") содержит SUB. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/decider.test.mjs --name DC-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-devices.md#приёмка-версии). Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая DC-00 и DC-01, DC-02, DC-03, DC-04, DC-05, DC-06, DC-07, DC-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 600 test:select --file test/contract/engine/decider.test.mjs`
- `regression` — `./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
