# 5.2–5.4. Engine и граница шага

[Типы](stage-5.md) · [Вход Analyzer и Catalog](stage-5-input.md) · [События](stage-5-events.md) · [Согласованные правила](stage-4-model.md)

## Definition → Circuit

Передаётся только в фоне. Прямой клиент библиотеки предоставляет ту же структуру. Engine не импортирует Project, Catalog, Worker, редактор и браузерные таймеры. Набор Facts и исполнитель событий передаются извне. Все поля ниже обязательны, если не помечены ?. Перечисления — строки.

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

- Версия и профиль совпадают с Facts. Один набор ID устройств, отдельный набор ID сетей. Устройства перечислены в стабильном порядке дерева и кода. ID сети разрешается ровно в одну Net. У обычного порта максимум одна сеть каждого цвета, повтор запрещён. Constant имеет пустой input. У Event списки содержат все уникальные доступные явные привязки по направлению, включая несколько разных сетей одного цвета. Никакая сеть не существует только за счёт события.
- Analyzer переводит r/g в red/green, приводит множество к порядку red затем green, пропуск портов и source к [], отсутствующее enabled к true, пустые ветви Decider к []. Не подставляет неизвестные операции. Только один из signals и sections, повторное имя группы требует одинаковых фильтров. Прямой API принимает нормализованное описание. Все числа проверять до расчёта. Арифметика сигналов int32. Все Condition кроме первой требуют logic, первая запрещает его. Each с OR недопустим. Не разрешать произвольный Meta в числовом операнде или Count. Поле копирования и constant взаимоисключающие. Режимы по действующим правилам V1 (V1 `2dea0f6:.cursor/docs/specs/api.md`) с заменой полей на camelCase, цветов на source и перечислений на локальные токены V2. Для сложения токен SUM как в реализации (V1 `2dea0f6:src/arithmetic.js`), иллюстративный ADD не второй вариант.
- Только поля своего режима Selector. Сохраняем перечень V1 (V1 `2dea0f6:src/selector-modes.js`). Все режимы, которые требуют отсутствующих данных профиля, дают unsupported-case. Несверенные с игрой случаи не получать догадкой.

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

Канонический пример одного устройства после разрешения r.n1. Имена раздела и координаты остаются в Analyzer.

```json
{"id":"c1","type":"constant","enabled":true,"input":[],"output":["n1"],
 "signals":[{"signal":{"type":"virtual","name":"signal-A","quality":"normal"},"constant":10}]}
```

При отсутствии n1 в networks вернуть unknown-id с path=/devices/0/output/0. Смешение режимов, нечисловой constant, некорректная маска или порт дают invalid-input. Перенос той же записи с output на input у Constant не проходит. У Bank multiplier — любое конечное число JS, включая 0.5, как в Constant V1 (V1 `2dea0f6:src/constant.js`). Значения сигналов по-прежнему i32. Проверка всей схемы предшествует замене прежнего экземпляра.

## Публичный API

- getCombinatorTypes() → список пяти type. getSchema(type) → {type:id,variants:{operation?:id,fields:{name:id,kind:id,required:bool,choices?:id[]}[]}[]}. getOperations(type) → id[]. Источник один у определения устройства. Варианты условий и режимов проверяются тем же валидатором, что обслуживает прямой API. Подсказка не может предложить DIV для условия Decider.
- createCircuit(Definition,Facts) → локальный неизменяемый Circuit. getNetwork(id) → Net, getCombinator(id) → Device, getNetworks(offset,limit), getCombinators(offset,limit) → соответствующие массивы. getConnections(networkId) → {networkId:id,deviceId:id,directions:(in|out)+}[] в порядке устройств. Объединять только внутри пары. Порядок направлений in, out. Не выполнять пользовательский код. Доступны одновременно независимые Simulation.
- circuit.createSimulation({historyLimit?:pos,executor?:EventPort}) → Simulation после инициализации. historyLimit=100 обратимых переходов, executor обязателен при наличии Event. Внутренние ссылки на сети создаются на прогон. Стартовая граница 0 включает постоянные источники. События инициализированы, main ещё не вызван.
- read(networkId,Channel) → i32, для отсутствующего значения 0. getSignals(networkId) → Count[] ненулевых сумм. getContributions(networkId,Channel) → {deviceId:id,value:i32}[] ненулевых выходов в порядке устройств. getDeviceState(id) → {deviceId:id,tick:nat,fields:JSON,outputs:Count[]}. Для каждого порта одного устройства выходная таблица общая, вклады разнесены по сетям. Неизвестный ID — ошибка.
- getChanges(base:nat) → {runId:uuid,base:nat,version:nat,tick:nat,channels:{networkId:id,signal:Channel,total:i32,parts:{deviceId:id,value:i32}[]}[]}. Меняются и сумма, и состав вкладов независимо. Пустые parts снимают строку, непустые при total=0 сохраняют. При недоступной базе gap, запросить полный срез. Номер состояния увеличивается и при Back, отдельно от версии представления UI.
- step(count:pos=1) → {runId:uuid,completed:nat,tick:nat,version:nat,stop:done|cancelled|error,fault?:Fault}. При stop=error обязателен fault с номером неудавшегося шага. До принятия команды обычный отказ Result. Незавершённый шаг не входит в completed. При ошибке на 75-м из 100 от нуля завершено 74. Одна команда в работе. Нет частичной публикации одного тика.
- back() и recall(tick:nat) → {runId:uuid,tick:nat,version:nat}. historyTicks() → nat[] доступных границ по возрастанию. historySnapshot(tick) → Checkpoint без изменения текущего состояния. Исчерпание history-exhausted. При ERR первое back снимает только ошибку. Следующее back применяет обратную разницу. При явном recall выбранная граница становится текущей, будущая ветвь удаляется.
- capture() → Checkpoint. restore(Checkpoint) → восстановленная граница с сохранёнными seed и runId, свежей версией выдачи и новым поколением транспорта. Без повторной инициализации. При переносе полного снимка история начинается с восстановленной точки. reset() освобождает состояние, возвращает готовый Circuit без показаний. Новый старт создаёт новые runId и seed.
- Checkpoint — непрозрачный для внешних потребителей объект {formatVersion:1,schemeId:uuid,profile:Profile,version:id,runId:uuid,tick:nat,seed:id,state:JSON}. Engine проверяет совместимость и состав до применения. state включает каналы и выходы, импульсы и остатки удержания, поля устройств, почту, состояние Selector, будущие активации. Отсутствие части — invalid-snapshot. Capture не является переносимым файлом проекта.

## Шаг и публикация

Все читают t. По подготовленным индексам активировать читателей конкретного канала и всей сети, события, таймеры и истечение импульсов. Каждое устройство максимум один раз на шаг. При первом шаге вычислить начальные выходы. Не пересчитывать чистые устройства из-за одной перестановки источников с прежней суммой. События всегда получают вызов. Подготовить изменения отдельно, проверить ответы и принятый контекст. Один commit добавляет запись обратных изменений и публикует t+1. При обычном отказе уничтожить черновик, оставить t с отметкой ERR для t+1. Переполнение, деление и сдвиги сверять с действующими правилами, не заменять исключение частичной записью.

Для RANDOM и методов событий аргументы генератора — seed прогона, фаза constructor либо step, читаемый тик, стабильный ID и индекс вызова от нуля внутри данного устройства и фазы. Пауза и Back не меняют seed, время компьютера и порядок обхода исключены. Значения разных прогонов вправе совпасть. Тестовый эталон сравнивает каждый тик и скрытые будущие причины активации, сохраняя один производственный планировщик.
