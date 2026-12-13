# Матрица приёмки форматтера событий 0007

## Область и проверенные формы

Это список для реализации тестов, а не утверждение, что текущий форматтер уже выдаёт все ожидаемые строки. На `c4e81d2e0a8c0d0fcdba1cc0ca40c5dbdfe645a0` в Docker отдельно проверены **31 корректная пара**. В каждой паре исходный и ожидаемый тексты приняты редактором, загружены через компилятор событий и выполнены в одном шаге `Circuit`. Результаты по состоянию и сигналу совпали. Ещё **6** защитных входов дают ожидаемую диагностику до форматирования. Для них проверка исполнения не применяется.

Формы документа — `export class Review extends EventCombinator` и именованный `Review { … }`. Обычные примеры используют синхронные инструкции, локальные числа, строки, массивы и объекты, `Network.red_1.set` и `Signal.Signals.signal_A`. В классе используется `this.state`, в именованном блоке — объявленное поле `this.total`. Внешнего импорта в корректных примерах нет. Функции и callback остаются локальными значениями, в опубликованном состоянии лежит JSON. См. [контракт событий](../../../docs/specs/event-combinator.md) и [пример сценария станций](../../../../src/scenario-examples.js).

`this.state.if()` исключён из матрицы. Как обращение к свойству он допустим в синтаксисе JavaScript, но это не API событий и функция не хранится в JSON-состоянии. Для проверки границы использован S05 с обычным локальным объектом и числовым полем `do`. Это простой доступ к данным, и исходник реально выполняется. Назначение случая — проверить, что имя после точки не считается управляющим ключевым словом.

## Как перенести в тесты

В ячейках находятся JSON-строки. `\n` — перенос, `\t` — табуляция. Если пометы **целый документ** нет, поместить фрагмент внутрь `main()` класса `Review`. Добавить две табуляции каждой непустой строке фрагмента. Для целого документа сохранить точные границы, включая строки шаблона. Для сигнальных кейсов зарегистрировать `red_1`, привязать её к блоку и сравнить сигнал A на границе 1. Для остальных сравнить указанное состояние после шага. В столбце «Итог» перечислены ожидаемые поля. Контроль до/после сравнивает всю пару состояние плюс сигналы.

Один параметризованный unit-набор проверяет точный текст одним вызовом, второй вызов побайтно равным первому и диагностику обоих вариантов. Для семантических контролей запускать только собственные фиксированные примеры через существующий движок или тестовый Worker. Тесты редактора не должны выполнять пользовательские сценарии через `eval` или `new Function`. До исправления отдельно записать, какие строки матрицы красные по тексту, какие по синтаксису и какие по поведению.

## Форматирование многострочных блоков

| ID | Случай | Вход | После одного вызова | Итог шага |
|---|---|---|---|---|
| F01 | Пример со скобкой у последнего вызова | `"if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1); } else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}"` | `"if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n} else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}"` | `{"signal":1}` |
| F02 | Заголовок и продолжение на отдельных строках | `"if (this.nextTick === 1)\n{\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n}\nelse\n{\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}"` | `"if (this.nextTick === 1) {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 1);\n} else {\n\tNetwork.red_1.set(Signal.Signals.signal_A, 0);\n}"` | `{"signal":1}` |
| F03 | Пробельная пустая строка перед else | `"if (this.nextTick === 1) {\n\tthis.state.total = 1;\n} \n  \nelse {\n\tthis.state.total = 0;\n}"` | `"if (this.nextTick === 1) {\n\tthis.state.total = 1;\n} else {\n\tthis.state.total = 0;\n}"` | `{"state":{"total":1}}` |
| F04 | Вложенный if и else if | `"if (this.nextTick > 0) {\n\tif (this.nextTick === 0) {\n\t\tthis.state.total = 0; }else if (this.nextTick === 1) {\n\t\tthis.state.total = 1;\n\t} else {\n\t\tthis.state.total = 2;\n\t}\n}"` | `"if (this.nextTick > 0) {\n\tif (this.nextTick === 0) {\n\t\tthis.state.total = 0;\n\t} else if (this.nextTick === 1) {\n\t\tthis.state.total = 1;\n\t} else {\n\t\tthis.state.total = 2;\n\t}\n}"` | `{"state":{"total":1}}` |
| F05 | Обычный for с разделителями в заголовке | `"let n = 0;\nfor (let i = 0; i < 3; i++)\n{\n\tn += i; }\nthis.state.total = n;"` | `"let n = 0;\nfor (let i = 0; i < 3; i++) {\n\tn += i;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F06 | for…of по локальному массиву | `"let n = 0;\nfor (const value of [1, 2]) { n += value;\n}\nthis.state.total = n;"` | `"let n = 0;\nfor (const value of [1, 2]) {\n\tn += value;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F07 | for…in по локальному объекту | `"const values = { a: 1, b: 2 };\nlet n = 0;\nfor (const key in values)\n{\n\tn += values[key]; }\nthis.state.total = n;"` | `"const values = { a: 1, b: 2 };\nlet n = 0;\nfor (const key in values) {\n\tn += values[key];\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F08 | while и отдельный соседний блок | `"let n = 0;\nwhile (n < 2)\n{\n\tn++;\n}\n{\n\tn += 1;\n}\nthis.state.total = n;"` | `"let n = 0;\nwhile (n < 2) {\n\tn++;\n}\n{\n\tn += 1;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F09 | Хвост do/while и следующий самостоятельный while | `"let n = 0;\ndo {\n\tn++;\n}\nwhile (n < 2);\nwhile (n < 3) {\n\tn++;\n}\nthis.state.total = n;"` | `"let n = 0;\ndo {\n\tn++;\n} while (n < 2);\nwhile (n < 3) {\n\tn++;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F10 | switch, case и default | `"switch (this.nextTick)\n{\n\tcase 1:\n\t\tthis.state.total = 1;\n\t\tbreak;\n\tdefault:\n\t\tthis.state.total = 0; }\n"` | `"switch (this.nextTick) {\n\tcase 1:\n\t\tthis.state.total = 1;\n\t\tbreak;\n\tdefault:\n\t\tthis.state.total = 0;\n}\n"` | `{"state":{"total":1}}` |
| F11 | try/catch без параметра/finally | `"let n = 0;\ntry\n{\n\tthrow new Error(\"local\"); }\ncatch\n{\n\tn = 2; }\nfinally\n{\n\tn++; }\nthis.state.total = n;"` | `"let n = 0;\ntry {\n\tthrow new Error(\"local\");\n} catch {\n\tn = 2;\n} finally {\n\tn++;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F12 | catch с параметром | `"try {\n\tthrow new Error(\"local\"); }\ncatch (error)\n{\n\tthis.state.total = error.message === \"local\" ? 1 : 0; }"` | `"try {\n\tthrow new Error(\"local\");\n} catch (error) {\n\tthis.state.total = error.message === \"local\" ? 1 : 0;\n}"` | `{"state":{"total":1}}` |
| F13 | Локальная синхронная функция | `"function count(value)\n{\n\treturn value + 1; }\nthis.state.total = count(2);"` | `"function count(value) {\n\treturn value + 1;\n}\nthis.state.total = count(2);"` | `{"state":{"total":3}}` |
| F14 | Стрелочный callback и суффикс }); | `"let n = 0;\n[1, 2].forEach(value => { n += value;\n});\nthis.state.total = n;"` | `"let n = 0;\n[1, 2].forEach(value => {\n\tn += value;\n});\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| F15 | Скобки класса и метода на отдельных строках (целый документ) | `"export class Review extends EventCombinator\n{\n\tmain()\n\t{\n\t\tthis.state.total = 1; }\n}"` | `"export class Review extends EventCombinator {\n\tmain() {\n\t\tthis.state.total = 1;\n\t}\n}"` | `{"state":{"total":1}}` |
| F16 | Именованный блок в редакторе схемы (целый документ) | `"Review\n{\n\ttotal = 0;\n\tmain()\n\t{\n\t\tthis.total += 1; }\n}"` | `"Review {\n\ttotal = 0;\n\tmain() {\n\t\tthis.total += 1;\n\t}\n}"` | `{"state":{"total":1}}` |

## Сохранение смысла и действующих отступов

Во всех этих строках ожидаемый текст совпадает с исходным. У S09 это прежнее выравнивание массива внутри вызова, подтверждённое базой `1d917de`. У S11 строка внутри шаблона намеренно начинается без отступа.

| ID | Случай | Вход и ожидаемый текст | Итог шага |
|---|---|---|---|
| S01 | Компактное тело и пустой блок | `"let n = 0;\nif (this.nextTick === 1) { n = 1; }\nif (n === 2) {}\nthis.state.total = n;"` | `{"state":{"total":1}}` |
| S02 | Необязательные фигурные скобки не добавляются | `"if (this.nextTick === 1) this.state.total = 1;"` | `{"state":{"total":1}}` |
| S03 | Объявление let перед самостоятельным блоком | `"let n\n{\n\tn = 2;\n}\nthis.state.total = n;"` | `{"state":{"total":2}}` |
| S04 | Обычный вызов перед самостоятельным блоком | `"let n = 0;\nfunction count() { n++; }\ncount()\n{\n\tn += 2;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| S05 | Ключевое слово как имя числового поля локального объекта | `"const phases = { do: 2 };\nlet n = phases.do\n{\n\tn++;\n}\nthis.state.total = n;"` | `{"state":{"total":3}}` |
| S06 | Перенос после return сохраняет undefined | `"function value() {\n\treturn\n\t{ value: 1 }\n}\nthis.state.total = value() === undefined ? 1 : 0;"` | `{"state":{"total":1}}` |
| S07 | Объект на строке return остаётся результатом | `"function value() {\n\treturn { value: 1 };\n}\nthis.state.total = value().value;"` | `{"state":{"total":1}}` |
| S08 | Объект, деструктуризация и выражение стрелки | `"const pair = () => ({ a: 2, b: 1 });\nconst { a, b } = pair();\nthis.state.total = a + b;"` | `{"state":{"total":3}}` |
| S09 | Массив внутри аргумента обычного вызова | `"function sum(items) { return items[0] + items[1]; }\nthis.state.total = sum(\n\t[\n\t\t1,\n\t\t2\n\t]\n);"` | `{"state":{"total":3}}` |
| S10 | Строка, шаблон с интерполяцией и регулярное выражение | `` "const s = \"} else {\";\nconst label = `row ${this.nextTick}\\n{tail}`;\nconst matched = /a{2}/.test(\"aa\");\nthis.state.total = s.length + (label.includes(\"{tail}\") && matched ? 1 : 0);" `` | `{"state":{"total":9}}` |
| S11 | Перенос внутри шаблона не разворачивает компактный блок (целый документ) | `` "export class Review extends EventCombinator {\n\tmain() {\n\t\tif (this.nextTick === 1) { this.state.label = `one\ntwo`; }\n\t}\n}" `` | `{"state":{"label":"one\ntwo"}}` |
| S12 | Комментарий после заголовка закрывает строку | `"if (this.nextTick === 1) // условие\n{\n\tthis.state.total = 1;\n}"` | `{"state":{"total":1}}` |
| S13 | Комментарий между ветками не переносится через токены | `"if (this.nextTick === 1) {\n\tthis.state.total = 1;\n}\n/* fallback */\nelse {\n\tthis.state.total = 0;\n}"` | `{"state":{"total":1}}` |
| S14 | Пустая строка между двумя инструкциями в теле | `"const a = 1;\n\nthis.state.total = a;"` | `{"state":{"total":1}}` |
| S15 | Две корректные инструкции на одной строке | `"this.state.total = 1; Network.red_1.set(Signal.Signals.signal_A, 2);"` | `{"state":{"total":1},"signal":2}` |

## Некорректный и незавершённый ввод

Во всех примерах полный исходник. Структурные преобразования отключены для неразобранной границы. Допустимо действующее безопасное выравнивание. Диагностика сохраняется, исходные значимые токены и текст литералов остаются на месте.

| ID | Случай | Вход | Ожидание |
|---|---|---|---|
| E01 | Два вызова без разделителя | `"export class Review extends EventCombinator {\n\tmain() {\n\t\tNetwork.red_1.set(Signal.Signals.signal_A, 1) Network.red_1.set(Signal.Signals.signal_A, 2)\n\t}\n}"` | `invalid-script`. Разделитель не вставляется. |
| E02 | Незаконченный if | `"export class Review extends EventCombinator {\n\tmain() {\n\t\tif (this.nextTick === 1) {"` | `invalid-script`. Закрывающие токены не достраиваются. |
| E03 | Незаконченный вызов сети | `"export class Review extends EventCombinator {\n\tmain() {\n\t\tNetwork.red_1.set(Signal.Signals.signal_A,"` | `invalid-script`. Закрывающие токены не достраиваются. |
| E04 | Незаконченный комментарий | `"export class Review extends EventCombinator {\n\tmain() {\n\t\t/* } else {"` | `invalid-script`. Закрывающие токены не достраиваются. |
| E05 | Импорт в пользовательском сценарии | `"import thing from '/thing.js';\nexport class Review extends EventCombinator {\n\tmain() {}\n}"` | `invalid-script`. Импорт не удаляется. |
| E06 | Незаконченный именованный блок | `"Review {\n\ttotal = 0;\n\tmain() {\n\t\tthis.total += 1;"` | `unclosed-block`. Закрывающие токены не достраиваются. |

## Проверки двух редакторов

| ID | Условия и действия | Результат |
|---|---|---|
| U01 | Отдельная страница событий, документ F01. Выделить `Signal.Signals.signal_A` в первом вызове. Нажать кнопку форматирования, затем действующий хоткей. Сделать один undo и один redo | Кнопка сразу даёт точный результат F01. Хоткей не создаёт ещё одну правку, выделение остаётся на том же токене. Undo возвращает вход, redo — ожидаемый текст |
| U02 | Редактор «События» на странице схемы, документ F16. Поставить каретку после `this.total`, нажать форматирование дважды, затем undo и redo | Одна запись в истории. Повтор сохраняет текст, позицию и ревизию. Undo и redo восстанавливают оба текста и соответствующие позиции |
| U03 | На странице событий проверить и выполнить один шаг F01 до форматирования. Отдельно открыть свежую копию, отформатировать, нажать «Проверить» и сделать тот же шаг | На границе 1 сигнал A равен 1 в обоих прогонах. История и диагностика через обычные действия редактора |
| U04 | Отдельная страница, уже оформленный корректный сценарий S01 с активным прогоном. Нажать кнопку форматирования | Не добавляется правка или принятое событие изменения, форматирование без правок сохраняет актуальный прогон |
| U05 | На обеих страницах выбрать соответствующий ошибочный пример E01 или E06, открыть диагностику, нажать форматирование | Ошибка остаётся видимой. Форматтер не пытается исполнить сценарий, соединить инструкции или закрыть незаконченный блок |

## Проверки производительности

- **P01.** Существующая стендовая фикстура `eventSource(20)` на 120 строках. Сравнить медианы чистого форматтера и кнопки до и после, на согласованных размерах окна и с переносом. Записать число повторов и оба значения. Замер чистой функции не выдавать за замер кнопки.
- **P02.** Синтетический, но рабочий сценарий в одном синхронном `main()`. Повторить валидный `Network.red_1.set(Signal.Signals.signal_A, 1);` на 120, 1200 и 4800 строках. Один и тот же вызов обновляет вклад в один канал, поэтому результат — A = 1. Сравнить чистый форматтер с `1d917de` и `c4e81d2` в одном Docker-образе, чередуя прогоны после прогрева. На предыдущем ревью наблюдались 10 → 135 мс на 1200 и 46 → 1902 мс на 4800. Проверка нужна для роста времени с длиной одного тела. Ожидается устранение повторного обхода истории токенов на каждой строке. Фиксированный порог миллисекунд в unit-тесте не нужен.
- **P03.** Дополнить длинный сценарий несколькими `switch`, локальными блоками и комментариями. Сравнить время и точный результат на двух размерах. Это отдельно проверяет, что исправление быстрого пути не убрало отступы веток и не сломало продолжения.

## Первое сравнение на `c4e81d2`

F03, F10, F15, F16 и S09 расходятся с ожидаемым текстом. S05 превращает валидный сценарий в синтаксически ошибочный. Остальные 25 корректных пар на текущем снимке выдают ожидаемый текст. Это статус первоначального зонда, а не итог выполнения задачи. U01–U05 и стенды P01–P03 выполняются Composer после реализации.
