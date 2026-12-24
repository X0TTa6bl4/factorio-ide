# Circuit и описание схемы

[Engine](README.md) · [Обзор архитектуры](../../architecture/overview.md) · [Игровые данные](../catalog/README.md)

## Вход Engine

Передаётся только нормализованное описание; прямой JS API предоставляет ту же структуру. Все поля обязательны, если не отмечены `?`; перечисления — строки.

```text
Color = red | green
Net = {id:id,color:Color}
Definition = {schemeId:uuid,profile:Profile,version:id,networks:Net[],devices:Device[],
              world?:{origin:nat,dayLength:pos},program?:Program}
Ports = {id:id,input:id[],output:id[]}
Operand = {constant:i32} | {signal:Channel|Meta,source:Color[]}
Meta = each | anything | everything
Count = {signal:Channel,constant:i32}
Filter = {signal:Channel,min:i32,max:i32|null}
Bank = {active:bool,multiplier:number,filters:Filter[],group?:id}
Cmp = GT | LT | EQ | GTE | LTE | NEQ
Condition = {leftOperand:Operand,rightOperand:Operand,operation:Cmp,logic?:AND|OR}
Output = {signal:Channel|Meta,constant:i32} | {signal:Channel|Meta,source:Color[]}
Device = Ports & (Constant | Arithmetic | Decider | Selector | Event)
Constant = {type:"constant",enabled:bool} & ({signals:Count[]} | {sections:Bank[]})
Arithmetic = {type:"arithmetic",leftOperand:Operand,rightOperand:Operand,
              operation:SUM|SUB|MUL|DIV|MOD|POW|SHL|SHR|AND|OR|XOR,outputSignal:Channel|each}
Decider = {type:"decider",conditions:Condition+,whenTrue:Output[],whenFalse:Output[]}
Selector = {type:"selector",operation:id} & ModeFields
Event = {type:"event",entry:id}
```

Профиль и версия совпадают с Facts. ID устройств уникальны; ID сетей уникальны и разрешаются ровно в одну Net. Устройство следует стабильному порядку дерева/кода. Обычный порт имеет максимум одну сеть каждого цвета без повторов. Constant не имеет входа. Event содержит все уникальные доступные явные привязки каждого направления; сеть не возникает только из-за события.

Analyzer переводит `r`/`g` в `red`/`green`, упорядочивает цвета red затем green, пропуски портов и source приводит к `[]`, отсутствующий enabled — к `true`, пустые ветви Decider — к `[]`. Неизвестные операции не подставляются. Прямой API принимает уже нормализованные данные. Числа проверяются до расчёта; арифметика сигналов int32. Условия кроме первого требуют logic; первое запрещает его. Each с OR недопустим. Meta недопустим в числовом Operand и Count. Фиксированное количество и копирование взаимоисключающие.

Selector принимает только поля собственного режима. Режимы, требующие отсутствующих Facts, возвращают `unsupported-case`; неуточнённые игровые случаи не угадываются. `SUM` — канонический токен сложения; `ADD` не является альтернативой. У Bank multiplier любое конечное JS-число, включая 0.5; сами количества сигналов — i32.

```json
{"id":"c1","type":"constant","enabled":true,"input":[],"output":["n1"],
 "signals":[{"signal":{"type":"virtual","name":"signal-A","quality":"normal"},"constant":10}]}
```

Если `n1` отсутствует в networks, ошибка `unknown-id` у `/devices/0/output/0`. Смешение режимов, нечисловой constant, плохая маска или порт — `invalid-input`. Перенос подключения Constant на input отклоняется. Проверка всей схемы предшествует замене прежнего экземпляра.

<a id="eng-016"></a>
### ENG-016 Поля режимов Selector

Указывать только поля выбранного режима. Проверки E07 и K03. У Constant выбирать только signals или sections. Одинаковая именованная группа секций требует совпадающего набора фильтров.

| operation | ModeFields |
|---|---|
| SELECT | sort:ASC или DESC, compare:Cmp, index:{constant:i32} либо {signal:Channel}. Ранг от нуля, равенство значений до сверки остаётся unsupported-case |
| COUNT | signal:Channel |
| RANDOM | interval:pos ≤ 4294967295, планировщик соблюдает удержание |
| STACK_SIZE, ROCKET_CAPACITY | Без дополнительных полей. Нужны stackSize или применимый вес предмета соответственно |
| QUALITY_FILTER | quality:Quality либо any, compare:Cmp. Для any только EQ |
| QUALITY_TRANSFER | source:{quality:Quality} либо {signal:Channel}, destination:Channel |
| QUALITY_SELECT | highest:bool |
| TIME | Хотя бы одно из gameTick, dayTick, dayLength со значениями Channel, без повторов. Обязателен world |

## Circuit API

`getCombinatorTypes()` возвращает список пяти типов. `getSchema(type)` возвращает `{type,variants:[{operation?,fields:[{name,kind,required,choices?}]}]}`; `getOperations(type)` — идентификаторы операций. Описание устройства является общим источником для валидации, подсказок и схемы; проверки вариантов теми же валидаторами.

`createCircuit(definition, facts)` возвращает локальный неизменяемый Circuit. Он хранит сети, упорядоченные устройства, подготовленные операции, маски и индексы зависимостей. Доступны `getNetwork(id)`, `getCombinator(id)`, `getNetworks(offset,limit)`, `getCombinators(offset,limit)` и `getConnections(networkId)`. Соединение имеет форму `{networkId,deviceId,directions:(in|out)+}`; порядок устройств сохранён, направления идут `in`, затем `out`. Объединение допускается только внутри пары network/device/direction; пользовательский код не исполняется. Несколько независимых Simulation могут использовать один Circuit.

<a id="eng-007"></a>
### ENG-007 Схема и индексы
Circuit неизменяем, ссылки по ID проверены до создания, большие списки читаются выборочно, связи подготовлены для исполнения. Проверки: E01–E04, E08.

<a id="eng-008"></a>
### ENG-008 Схемы возможностей
Типы, операции и поля берутся из общего определения конкретного устройства; подсказки не подменяют валидацию. Проверки: E05–E07.
