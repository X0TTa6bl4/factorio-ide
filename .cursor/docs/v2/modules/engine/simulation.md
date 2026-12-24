# Simulation, шаги и история

[Engine](README.md) · [События](events.md) · [Обзор архитектуры](../../architecture/overview.md)

## Создание и чтение

`circuit.createSimulation({historyLimit?:pos,executor?:EventPort})` создаёт независимый прогон после инициализации. Лимит истории по контракту этапа 5 по умолчанию 100 обратимых переходов. При наличии Event executor обязателен. Граница 0 включает постоянные источники; события уже инициализированы, `main` ещё не вызывался. Сетевые ссылки и планировщик создаются на прогон.

Целевой JS API. Здесь catalog уже открыт и содержит виртуальные сигналы A–D. В примере успешного запуска каждый step завершается с stop=done. Функция checked раскрывает Result только для краткости. На границе 0 источник уже публикует A. На первом шаге B=20, а потребители B читают ещё границу 0. На втором шаге проверяются сразу Decider и Selector.

```js
function checked(result) {
  if (!result.ok) throw new Error(result.error.code)
  return result.value
}

const facts = checked(catalog.getEngineData())
const A = { type: "virtual", name: "signal-A", quality: "normal" }
const B = { ...A, name: "signal-B" }
const C = { ...A, name: "signal-C" }
const D = { ...A, name: "signal-D" }
const definition = {
  schemeId: "bb34e36a-19bc-49c9-b57f-22f873fe804c",
  profile: facts.profile, version: facts.version,
  networks: [
    { id: "n1", color: "red" }, { id: "n2", color: "green" },
    { id: "n3", color: "red" }
  ],
  devices: [
    { id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
      signals: [{ signal: A, constant: 10 }] },
    { id: "mul", type: "arithmetic", input: ["n1"], output: ["n2"],
      leftOperand: { signal: A, source: ["red"] },
      rightOperand: { constant: 2 }, operation: "MUL", outputSignal: B },
    { id: "cmp", type: "decider", input: ["n2"], output: ["n3"],
      conditions: [{ leftOperand: { signal: B, source: ["green"] },
        operation: "GT", rightOperand: { constant: 15 } }],
      whenTrue: [{ signal: C, constant: 1 }], whenFalse: [] },
    { id: "count", type: "selector", input: ["n2"], output: ["n3"],
      operation: "COUNT", signal: D }
  ]
}
const circuit = checked(Engine.createCircuit(definition, facts))
const connections = checked(circuit.getConnections("n2"))
const sim = checked(await circuit.createSimulation({ historyLimit: 100 }))
checked(await sim.step())
const b1 = checked(sim.read("n2", B)) // 20
checked(await sim.step())
const c2 = checked(sim.read("n3", C)) // 1
const d2 = checked(sim.read("n3", D)) // 1
const parts = checked(sim.getContributions("n3", C)) // вклад cmp
```

Устройства описываются формами из circuit.md. Arithmetic: SUM, SUB, MUL, DIV, MOD, POW, SHL, SHR, AND, OR, XOR; входные сигналы суммируются по выбранным цветам, результат — int32. Decider принимает непустые conditions; у первого нет logic, у последующих есть AND/OR; ветви `whenTrue` и `whenFalse` — массивы выходов (пустой массив означает отсутствие). Фиксированный выход и копирование взаимно исключены. Selector требует operation своего семейства и только поля его режима.

`read(networkId, channel)` возвращает i32, отсутствующее значение — 0. `getSignals(networkId)` возвращает ненулевые суммарные Count. `getContributions(networkId, channel)` возвращает ненулевые `{deviceId,value}` по порядку устройств. Таблица выходов общая для портов одного устройства, вклады разнесены по сетям. `getDeviceState(id)` даёт `{deviceId,tick,fields,outputs}`. Неизвестный ID — ошибка.

`getChanges(base)` даёт `{runId,base,version,tick,channels:[{networkId,signal,total,parts:[{deviceId,value}]}]}`. Изменение суммы и состава вкладов учитывается независимо: пустые parts удаляют строку; непустые parts сохраняются даже при total=0. Недоступная база возвращает gap, после которого нужен полный срез. Счётчик состояния растёт и при Back, независимо от UI revision.

<a id="eng-009"></a>
### ENG-009 Снимки входов
Все устройства читают завершённое состояние t, а отсутствующий сигнал читается как 0; изменения вкладов видны даже при прежней сумме. Проверки: E05–E08.

## Шаг и ошибка

`step(count:pos=1)` возвращает `{runId,completed,tick,version,stop,fault?}`; stop — done, cancelled или error. При `error` fault обязателен и указывает неудавшийся шаг. Обычный отказ до принятия команды возвращается как Result. Одна команда в работе; незавершённый шаг не входит в completed. При отказе на 75-м из 100 завершено 74.

На шаге t→t+1 устройства активируются по индексу читателей каналов и всей сети, событиям, таймерам и истечению импульсов. Каждое устройство максимум один раз за шаг; при первом шаге вычисляются начальные выходы. Чистое устройство не пересчитывается из-за перестановки источников при неизменной сумме. События вызываются всегда. Изменения готовятся отдельно; после проверки ответов и контекста один commit добавляет обратимую запись и публикует t+1. Нет частичной публикации тика. При обычной ошибке черновик уничтожается, t остаётся последней завершённой границей с отметкой ERR для t+1. Полный пересчёт допустим только как независимый тестовый эталон.

```js
const reply = await sim.step(3)
if (!reply.ok) {
  console.error(reply.error.code) // команда отклонена до начала
} else if (reply.value.stop === "error") {
  console.error(reply.value.fault)
  // Только при подтверждённом откате, вне состояния lost
  checked(await sim.back()) // снять ERR, сохранив последний целый тик
}
```

Переполнение, деление и сдвиги следуют согласованным правилам и не записывают частичный результат. Повтор шага после Back воспроизводим при том же seed и исходном состоянии.

<a id="eng-010"></a>
### ENG-010 Публикация результата
Только успешный commit делает t+1 видимым и добавляет историю; при fault остаётся t и нет частичных выходов/сообщений. Проверки: E05, E08, E12.

## История, seed и восстановление

`back()` и `recall(tick)` возвращают `{runId,tick,version}`. `historyTicks()` — доступные границы по возрастанию; `historySnapshot(tick)` возвращает Checkpoint без сдвига текущего состояния. При `history-exhausted` граница не меняется. Явный recall выбирает границу текущей и удаляет будущую ветвь. После ERR первое back снимает только ошибку, следующее применяет обратную разницу.

`capture()` возвращает непрозрачный объект `{formatVersion:1,schemeId,profile,version,runId,tick,seed,state}`. `state` включает каналы, выходы, импульсы и остатки удержания, поля устройств, почту, Selector и будущие активации. Engine проверяет совместимость и полноту до применения; неполный снимок даёт `invalid-snapshot`. `restore(checkpoint)` сохраняет seed/runId и границу, назначает свежую версию выдачи и новое поколение транспорта, не повторяет инициализацию. Перенесённый checkpoint начинает историю с восстановленной точки. Это снимок исполнения, не файл проекта.

`reset()` освобождает состояние и возвращает готовый Circuit без показаний. Следующий старт создаёт новый runId и seed. Изначально seed новый для первого старта и нового запуска после reset; вручную не задаётся. RANDOM и методы событий используют seed, фазу constructor/step, читаемый tick, стабильный ID и индекс вызова от нуля в фазе устройства. Пауза, Back и restore сохраняют seed; время машины и порядок обхода не участвуют. Разные прогоны могут совпасть.

```js
const checkpoint = checked(await sim.capture())
const ticks = checked(await sim.historyTicks())
const prior = checked(await sim.historySnapshot(ticks.at(-1)))
checked(await sim.back())
checked(await sim.restore(checkpoint)) // без повторной инициализации
```

<a id="eng-011"></a>
### ENG-011 Обратимые границы
Back, recall, capture и restore сохраняют полное будущее исполнения и не повторяют уже опубликованные эффекты; ветка после recall отбрасывается. Проверки: E09–E10, E12.

<a id="eng-012"></a>
### ENG-012 Повторяемая случайность
Генерация привязана к seed, тик/фазе, стабильному ID и локальному индексу вызова, а не к часам или порядку обхода. Проверки: E10.
