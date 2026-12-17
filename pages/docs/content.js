/** Реестр пользовательского руководства. Меню и оглавление строятся из этих данных. */

import {
  ARRIVAL_SOURCE, DISPATCHER_SOURCE, LAMP_SCHEME, LAMP_SOURCE, PHASE_SCHEME, PHASE_SOURCE,
  STATION_SOURCE, STORAGE_SOURCE, TRAIN_SOURCE,
} from "./event-entities.js";
import { twoStationScheme } from "../../src/scenario-examples.js";
import { CATALOG_VERSION, RELEASE_NOTE, VERSION_CHECKED_ON } from "../release.js";

export const DOC_HOME = "start";

/** Прежние адреса статьи о станциях открывают событийные сценарии. */
export const DOC_ALIASES = {
  trains: "event-entity-station",
  "trains-example": "event-entity-station",
  "trains-limits": "event-entity-limits",
  "lamp-condition": "event-entity-lamp",
  "lamp-limits": "event-entity-lamp",
  "storage-example": "event-entity-storage",
  "storage-limits": "event-entity-storage",
};

export const DOC_SAMPLES = {
  quickStart: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 12 }]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: 1 }]
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 12 },
      { tick: 0, network: "red_2", signal: "signal-A", absent: true },
      { tick: 1, network: "red_1", signal: "signal-A", value: 12 },
      { tick: 1, network: "red_2", signal: "signal-A", value: 1 },
    ],
  },
  configurationValues: {
    text: `const IronPlate = Signal.Intermediate.iron_plate

Constant(
  enabled: true,
  signals: [
    { signal: IronPlate, constant: 2 },
    { signal: IronPlate, constant: 5 },
  ],
  red_output: red_1
)`,
    steps: 1,
    expect: [
      { tick: 1, network: "red_1", signal: "iron-plate", value: 7 },
    ],
  },
  deciderCopy: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 12 }]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: true, green: false, signal: Signal.Signals.signal_A }]
})`,
    steps: 1,
    expect: [
      { tick: 1, network: "red_2", signal: "signal-A", value: 12 },
    ],
  },
  deciderElse: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 10 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }],
  when_false: [{ signal: Signal.Signals.signal_B, constant: 2 }]
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 3 },
      { tick: 0, network: "red_2", signal: "signal-B", absent: true },
      { tick: 1, network: "red_2", signal: "signal-B", value: 2 },
    ],
  },
  deciderAnd: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [
    { signal: Signal.Signals.signal_A, constant: 1 },
    { signal: Signal.Signals.signal_C, constant: 1 }
  ]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }, {
    logic: Decider.Logic.OR,
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_B },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }, {
    logic: Decider.Logic.AND,
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_C },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_D, constant: 1 }]
})`,
    steps: 1,
    expect: [
      { tick: 1, network: "red_2", signal: "signal-D", value: 1 },
    ],
  },
  deciderSilent: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 12 }]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 100 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})`,
    steps: 1,
    expect: [
      { tick: 1, network: "red_1", signal: "signal-A", value: 12 },
      { tick: 1, network: "red_2", signal: "signal-B", absent: true },
    ],
  },
  deciderCopyMissing: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 12 }]
})

Decider({
  red_input: red_1,
  red_output: red_2,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ red: true, green: false, signal: Signal.Signals.signal_B }]
})`,
    steps: 1,
    expect: [
      { tick: 1, network: "red_2", signal: "signal-B", absent: true },
      { tick: 1, network: "red_2", signal: "signal-A", absent: true },
    ],
  },
  arithmeticSum: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 10 }]
})

Arithmetic({
  red_input: red_1,
  green_output: green_1,
  left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 10 },
      { tick: 0, network: "green_1", signal: "signal-A", absent: true },
      { tick: 1, network: "green_1", signal: "signal-A", value: 12 },
    ],
  },
  constantHold: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 12 }]
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 12 },
      { tick: 1, network: "red_1", signal: "signal-A", value: 12 },
    ],
  },
  constantOff: {
    text: `Constant({
  enabled: false,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 9 }]
})`,
    steps: 0,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", absent: true },
    ],
  },
  selectorCount: {
    text: `Constant({
  enabled: true,
  red_output: red_items,
  signals: [
    { signal: Signal.Signals.signal_A, constant: 100 },
    { signal: Signal.Signals.signal_B, constant: -2 }
  ]
})

Selector({
  operation: Selector.Operation.COUNT,
  signal: Signal.Signals.signal_C,
  red_input: red_items,
  red_output: red_count
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_items", signal: "signal-A", value: 100 },
      { tick: 0, network: "red_items", signal: "signal-B", value: -2 },
      { tick: 0, network: "red_count", signal: "signal-C", absent: true },
      { tick: 1, network: "red_count", signal: "signal-C", value: 2 },
    ],
  },
  selectorPick: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
})

Selector({
  red_input: red_1,
  red_output: red_2,
  operation: Selector.Operation.SELECT,
  sort: Selector.Sort.DESC,
  index: { constant: 0 },
  compare: Selector.Compare.EQ
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_2", signal: "signal-A", absent: true },
      { tick: 1, network: "red_2", signal: "signal-A", value: 5 },
    ],
  },
  feedback: {
    text: `Arithmetic({
  green_input: green_count,
  green_output: green_count,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
    steps: 3,
    expect: [
      { tick: 0, network: "green_count", signal: "signal-A", absent: true },
      { tick: 1, network: "green_count", signal: "signal-A", value: 1 },
      { tick: 3, network: "green_count", signal: "signal-A", value: 3 },
    ],
  },
  networkSum: {
    text: `Constant({
  enabled: true,
  red_output: red_bus,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})

Constant({
  enabled: true,
  red_output: red_bus,
  signals: [{ signal: Signal.Signals.signal_A, constant: 7 }]
})`,
    steps: 0,
    expect: [
      { tick: 0, network: "red_bus", signal: "signal-A", value: 10 },
    ],
  },
  networkCancel: {
    text: `Constant({
  enabled: true,
  red_output: red_bus,
  signals: [{ signal: Signal.Signals.signal_A, constant: 3 }]
})

Constant({
  enabled: true,
  red_output: red_bus,
  signals: [{ signal: Signal.Signals.signal_A, constant: -3 }]
})`,
    steps: 0,
    expect: [
      { tick: 0, network: "red_bus", signal: "signal-A", value: 0 },
    ],
  },
  colorSum: {
    text: `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 2 }]
})

Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 5 }]
})

Arithmetic({
  red_input: red_1,
  green_input: green_1,
  red_output: red_out,
  left_operand: { red: true, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 2 },
      { tick: 0, network: "green_1", signal: "signal-A", value: 5 },
      { tick: 0, network: "red_out", signal: "signal-A", absent: true },
      { tick: 1, network: "red_out", signal: "signal-A", value: 7 },
    ],
  },
  brokenOutput: {
    text: `Decider({
  red_input: red_1,
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_A }]
})`,
    diagnostic: "invalid-output",
  },
  twoStations: {
    text: twoStationScheme("a", { includeLegacyEvent: false }),
    steps: 26,
    expect: [
      { tick: 0, network: "green_1", signal: "signal-C", value: 1 },
      { tick: 0, network: "green_ready_a", signal: "signal-A", value: 1 },
      { tick: 0, network: "green_ready_b", signal: "signal-A", absent: true },
      { tick: 0, network: "green_5", signal: "signal-T", absent: true },
      { tick: 19, network: "green_clock", signal: "signal-A", value: 19 },
      { tick: 19, network: "green_5", signal: "signal-T", absent: true },
      { tick: 20, network: "green_clock", signal: "signal-A", value: 20 },
      { tick: 20, network: "green_5", signal: "signal-T", value: 1 },
      { tick: 26, network: "green_5", signal: "signal-T", value: 1 },
      { tick: 26, network: "red_pick_a", signal: "signal-C", absent: true },
      { tick: 26, network: "green_seen_a", signal: "signal-B", absent: true },
    ],
  },
  phaseScale: {
    text: PHASE_SCHEME,
    steps: 1,
    expect: [
      { tick: 0, network: "green_1", signal: "signal-A", absent: true },
      { tick: 0, network: "green_1", signal: "signal-B", absent: true },
      { tick: 1, network: "green_1", signal: "signal-A", absent: true },
      { tick: 1, network: "green_1", signal: "signal-B", absent: true },
    ],
  },
  lampInput: {
    text: LAMP_SCHEME,
    steps: 1,
    expect: [
      { tick: 0, network: "red_1", signal: "signal-A", value: 4 },
      { tick: 1, network: "red_1", signal: "signal-A", value: 4 },
    ],
  },
  unknownPath: {
    text: `Constant({
  enabled: true,
  signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }]
})`,
    diagnostic: "unknown-path",
  },
};

function sample(id, caption, label) {
  return { sample: id, caption, label, language: "configuration" };
}

export const DOC_GROUPS = [
  {
    title: "Начало работы",
    articles: [
      {
        slug: "start",
        title: "Что делает f logic",
        lead: "Редактор и пошаговая симуляция логических сетей: вы описываете устройства текстом, запускаете тики и смотрите количества сигналов.",
        related: [{ target: "compatibility", label: "Границы совместимости" }],
        seeAlso: [
          { target: "quick-start", label: "Первая схема" },
          { target: "editor", label: "Редактор" },
        ],
        sections: [
          {
            id: "start-bounds",
            title: "Что умеет приложение",
            blocks: [
              { html: "<p>Рабочий экран — редактор обычных комбинаторов. В тексте задаются сети, постоянный, арифметический, сравнивающий и выбирающий комбинаторы. Станция, поезд, хранилище и лампа описаны в <a href=\"#event-entities\" data-doc-target=\"event-entities\">готовых событийных сценариях</a>. Отдельная страница ведёт событийный сценарий: это инструмент проверки, его нет в Factorio.</p>" },
              { html: "<p>Симуляция считает проектную модель. Каталог сигналов сверен со снимком Factorio, но игровой прогон этих схем не выполнялся.</p>" },
            ],
          },
          {
            id: "start-open",
            title: "Куда переходить",
            blocks: [
              { html: "<p>Редактор открывается с корня сайта и по адресу конфигурации. Оба адреса одного размещения — один и тот же черновик. Кнопка «Меню» на рабочих страницах открывает «Документация», «Настройки», «Сохранить», «Загрузить» и «Очистить проект». В руководстве та же кнопка открывает «В редактор» и «Настройки»: первый пункт возвращает к черновику и не подставляет другой текст. Пунктов «Документация» и «Очистить проект» в меню руководства нет. Панель выезжает сбоку, а кнопка остаётся на своём месте. На телефоне у экрана с пультом отдельной строки со знаком нет: та же кнопка стоит в пульте. В руководстве и на экранах без пульта она остаётся в шапке. Закрыть можно повторным нажатием, касанием мимо панели и Escape. Само открытие меню текст схемы не меняет.</p>" },
              { html: "<p>Примеры, просмотр сетей, контур, отладчик и файл схемы — отдельные экраны. У них нет общего прогона с открытым редактором.</p>" },
            ],
          },
        ],
      },
      {
        slug: "quick-start",
        title: "Первая схема",
        lead: "Постоянный источник пишет signal-A в одну красную сеть, сравнивающий при A > 0 выдаёт фиксированную единицу в другую.",
        related: [
          { target: "networks-ports", label: "Подключение к сетям" },
          { target: "simulation-controls", label: "Запуск и шаг" },
        ],
        seeAlso: [
          { target: "decider-fixed", label: "Фиксированный выход" },
          { target: "constant", label: "Постоянный комбинатор" },
          { href: "../../index.html", label: "Открыть редактор" },
        ],
        sections: [
          {
            id: "quick-start-paste",
            title: "Вставить код",
            blocks: [
              { html: "<p>Откройте <a href=\"../../index.html\">редактор</a>. В поле кода замените текст примером ниже. «Очистить проект» в меню шапки возвращает стартовый таймер раздела Main и спрашивает подтверждение, если черновик уже изменён. Для этого прохода вставьте листинг сами.</p>" },
              { steps: [
                "Постоянный комбинатор пишет signal-A в red_1: это имя и становится сетью.",
                "Сравнивающий читает red_1 и при A > 0 пишет signal-A = 1 в red_2.",
                "Отдельной строки объявления сети нет.",
              ] },
              sample("quickStart", "Конфигурация · первая схема", "Первая схема: постоянный и сравнивающий"),
            ],
          },
          {
            id: "quick-start-run",
            title: "Запустить и сделать шаг",
            blocks: [
              { html: "<p>Нажмите «Запустить». Появится граница 0: в таблице «Сети» у <code>red_1</code> видно <strong>signal-A = 12</strong>. В <code>red_2</code> сигнала A нет: сравнивающий публикует выход на следующей границе. Нажмите «Шаг». Тик станет 1, в <code>red_2</code> появится <strong>signal-A = 1</strong>. В <code>red_1</code> по-прежнему 12.</p>" },
              { result: "Граница 0: red_1 signal-A = 12, в red_2 сигнала A нет. После одного шага red_2 signal-A = 1." },
            ],
          },
          {
            id: "quick-start-reset",
            title: "Сбросить",
            blocks: [
              { html: "<p>«Сброс» в редакторе снимает прогон и возвращает вид до запуска: тик «—», пустая таблица, без индексов. Текст в поле не меняется. Следующий «Шаг» снова открывает границу 0, и во входной сети снова видно signal-A = 12. «Шаг назад» до сброса откатывает снимок и тоже не трогает код. Первая содержательная правка даёт тот же пустой вид.</p>" },
              { html: "<p>Если условие не выполняется или выход записан неполно, смотрите <a href=\"#problems\" data-doc-target=\"problems\">решение проблем</a>.</p>" },
            ],
          },
        ],
      },
      {
        slug: "compatibility",
        title: "Совместимость",
        lead: "Снимок каталога и граница того, что приложение готово утверждать про Factorio.",
        related: [{ target: "start-bounds", label: "Границы приложения" }],
        seeAlso: [{ target: "problems", label: "Решение проблем" }],
        sections: [
          {
            id: "compatibility-version",
            title: "Версия каталога",
            blocks: [
              { html: `<p>${RELEASE_NOTE}</p>` },
              { html: `<p>Номер снимка — ${CATALOG_VERSION}. Дата проверки stable — ${VERSION_CHECKED_ON}. Профиль редактора — base, пока текст не открыт как файл другого профиля. Дата проверки входит в текст выше.</p>` },
            ],
          },
          {
            id: "compatibility-limits",
            title: "Что это не обещает",
            blocks: [
              { html: "<p>Демонстрации считают по проектной модели. Игровой прогон схем не выполнялся, совместимость вычислений с игрой не заявлена. Неподдержанный режим остаётся ошибкой конфигурации или шага, а не тихим игровым значением по умолчанию.</p>" },
              { html: "<p>Отсутствующий файл — это ответ сервера об отсутствии ресурса, а не режим Factorio. Черновик редактора хранится в браузере для адреса сайта и не подменяется чтением этой статьи. Другой адрес того же сайта и другой браузер держат свою копию.</p>" },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Редактор",
    articles: [
      {
        slug: "editor",
        title: "Редактор",
        lead: "Поле кода на корневом адресе и на странице конфигурации. Подсказки, сети, клавиши, отмена и переход к ошибке.",
        related: [
          { target: "networks-create", label: "Имена сетей" },
          { target: "signals-catalog", label: "Каталог сигналов" },
          { target: "editor-cloud", label: "Google Диск" },
        ],
        seeAlso: [
          { target: "quick-start", label: "Первая схема" },
          { target: "problems-unknown", label: "Неизвестный путь" },
          { href: "../../index.html", label: "Редактор" },
          { href: "../configure/index.html", label: "Тот же редактор" },
        ],
        sections: [
          {
            id: "editor-input",
            title: "Ввод кода",
            blocks: [
              { html: "<p>Текст — конфигурация устройств, а не произвольный исполняемый сценарий. Свободный JavaScript остаётся на <a href=\"../event/index.html\">странице события</a>. Написанный текст, в том числе пустой и с ошибкой, сохраняется в этом браузере для адреса сайта через короткое время после ввода и возвращается после перезагрузки, закрытия вкладки и нового открытия того же браузера. Уход со страницы тоже записывает ожидающий текст. Если браузер не открывает хранилище, страница всё равно открывается: текст остаётся на экране, причина показана, «Сохранить» отдаёт файл, а уход с несохранённым текстом спрашивает подтверждение. Запись не синхронизируется с GitHub и не переносится на другое устройство. Очистка данных сайта в браузере удаляет её. «Сохранить» сохраняет файл с текстом схемы, кодом и настройками сценария; «Загрузить» возвращает этот файл и не запускает код.</p>" },
              { html: "<p>Примеры в этом руководстве показывают тот же текст теми же цветами, что поле схемы или сценария. Блок нельзя править и запускать: «Копировать» и выделение берут исходные пробелы, табуляции и переводы строк. Длинный листинг переносится по ширине статьи и прокручивается вместе с ней, своей вертикальной или горизонтальной прокрутки у него нет. Размер кода в «Настройках» меняет и эти примеры. Перенос длинных строк в «Настройках» меняет поля редактора и не включает прокрутку внутри листинга. Короткие имена в предложениях остаются без разбора.</p>" },
              { html: "<p>На телефоне шапка с «Код», «Сети», «События», форматированием и историей остаётся на виду, пока открыта экранная клавиатура. Длинный текст прокручивается в поле. Каретка и подсказки остаются над клавиатурой. Поворот экрана и закрытие клавиатуры возвращают обычную высоту и не сбрасывают фокус или историю.</p>" },
              { html: "<p>«Настройки» в меню шапки задают размер кода, показ длинных строк и переносы объектов по типу. Размер общий для поля схемы, сценария и примеров здесь. Перенос в поле редактора только раскладывает длинную строку на экране: сам текст, номера строк и форматирование не меняются. Переносы по типу — отдельно: «Автоматически», «В одну строку», «По полю на строку» или «Свои переносы» с выбором полей, перед которыми начинается новая строка. «Автоматически» оставляет правила форматтера, поля переносов видны только в «Свои переносы». Один выбор действует на все объекты этого типа. У <code>OperandConst</code> нет имени в тексте: <code>{ constant: 20 }</code> в <code>left_operand</code> и такой же объект в <code>right_operand</code> переносятся одинаково. Смена настройки сама текст не переписывает — это делает «Форматировать код». Ширина телефона профиль не выбирает. Пункт открывает отдельный экран в той же вкладке с разделами «Редактор» и «Облако»: выбранный вид действует сразу, «Назад», Escape или шаг в истории возвращают к исходному месту. «Сбросить настройки» в разделе «Редактор» возвращает размер 12, выключает показ переноса и режимы всех типов. Код, схемы и история правок при этом не очищаются. Настройки запоминаются в браузере отдельно от черновика.</p>" },
              { html: "<p>«Очистить проект» стоит в меню шапки, отдельно от пульта «Запустить / Шаг / Сброс». Если схема или сценарий отличаются от исходных, пункт описывает потерю правок и спрашивает подтверждение. У проекта с включённой синхронизацией в Google Диск перед очисткой сначала отправляется текущий снимок; при успешной записи предупреждение о потере не показывается. Сбой отправки открывает выбор: оставить текст или очистить без записи в облако. Отмена оставляет текст, настройки, историю и текущий прогон. Пустой проект открывает раздел Main со стартовым таймером и с заготовкой <code>Block { main() }</code> на экране «События». Согласие на очистку возвращает тот же таймер: постоянный и сравнивающий комбинаторы с сигналом <code>signal_clock</code> на <code>red_1</code>, ту же заготовку блока и настройки сценария. «Новый раздел» открывается пустым. Уже записанный черновик при открытии не заменяется. Согласие останавливает прогон и забывает прежний черновик этого адреса. После нового открытения старый код не возвращается. Файл на Google Диске при очистке не удаляется. На других рабочих страницах тот же пункт меняет только этот черновик и не уходит с экрана.</p>" },
            ],
          },
          {
            id: "editor-cloud",
            title: "Облако и Google Диск",
            blocks: [
              { html: "<p>Раздел «Облако» в «Настройках» подключает Google Диск к этому адресу сайта. Для сайта на GitHub Pages параметры Google заданы в приложении. Для других развёртываний владелец сайта может указать их через meta-теги <code>google-drive-client-id</code>, <code>google-drive-api-key</code> и <code>google-drive-app-id</code>. «Синхронизировать с облаком» открывает стандартные формы Google и выбор папки. Полностью отменённый вход или выбор папки не меняют уже сохранённую привязку. В браузере запоминаются аккаунт и папка. Токен доступа хранится в том же локальном хранилище браузера, что и текст комбинаторов, и переживает перезагрузку страницы. Срок задаёт Google; когда он вышел или Диск отключён, для записи и чтения нажмите «Переподключить». «Открыть папку в Google Диске» ведёт в выбранную папку. «Изменить папку» переносит новые сохранения и список «Открыть» в другое место; файлы в прежней папке остаются на Диске. «Отключить Google Диск» прекращает облачные запросы и не удаляет локальный черновик и уже записанные копии.</p>" },
              { html: "<p>Без интернета или при истёкшем доступе редактор продолжает работать с локальным черновиком: автосохранение в браузере и меню «Сохранить» / «Загрузить» для файла <code>f-logic-draft</code> не зависят от Google. Облачные запросы не выполняются, пока нет подключения и действующего токена. Пока у проекта выключена «Синхронизировать этот проект», его текст на Диск не отправляется, даже если папка уже выбрана.</p>" },
              { html: "<p>У каждого проекта есть отображаемое имя и переключатель «Синхронизировать этот проект». Имя файла на Диске и внутренний идентификатор проекта — разные поля: два проекта с одинаковым именем получают отдельные файлы (<code>Имя (2).json</code> рядом с уже занятыми). Включённая синхронизация отправляет снимок workbench в выбранную папку примерно через 400&nbsp;мс после правок и по кнопке «Синхронизировать сейчас». На экране видны отдельные локальное состояние, облачная запись и время последней подтверждённой отправки; при сбое — «Повторить» или «Переподключить». Если содержимое на Диске разошлось с локальным, открывается модалка: «Открыть облачную версию» или «Сохранить мою версию как копию»; закрытие без выбора оставляет ваш текст.</p>" },
              { html: "<p>Список «Открыть» в разделе «Облако» строится по файлам непосредственно в выбранной папке, в том числе добавленным вручную в Google Диске; отдельный Picker при каждом открытии не нужен. Одинаковые имена в списке различаются по дате и хвосту идентификатора. Ошибка чтения, отмена загрузки или смена папки во время запроса не заменяют открытый черновик. Файл без права обновления можно открыть для чтения и при необходимости сохранить свою копию в папку с синхронизацией к ней. Меню «Сохранить» и «Загрузить» по-прежнему работают с локальным файлом черновика и не подменяют облачную запись проекта.</p>" },
            ],
          },
          {
            id: "editor-variables",
            title: "Переменные и короткая запись",
            blocks: [
              { html: "<p>Комбинаторы задаются вызовом <code>Constant(…)</code>, <code>Arithmetic(…)</code>, <code>Decider(…)</code> и <code>Selector(…)</code>: поля перечисляются прямо в круглых скобках. У вложенных объектов, например элемента <code>signals</code> или операнда, фигурные скобки остаются.</p>" },
              { html: "<p>Общий сигнал объявляют один раз в начале текста раздела: <code>const IronPlate = Signal.Intermediate.iron_plate</code>. Имя видно только в этом разделе. В настройках комбинаторов вместо длинного пути пишут <code>IronPlate</code>. Смена объявления меняет сигнал во всех местах, где на него ссылаются.</p>" },
              { html: "<p>Создавать комбинаторы через <code>new</code> <strong>НАСТОЯТЕЛЬНО НЕ РЕКОМЕНДУЕТСЯ</strong>. Запись <code>constant имя = new Constant({ … })</code> по-прежнему читается для старых схем. Повторяющиеся сигналы <strong>НАСТОЯТЕЛЬНО РЕКОМЕНДУЕТСЯ</strong> выносить в <code>const</code>, как железные плиты и руда в примере станций проекта.</p>" },
              sample("configurationValues", "Конфигурация · переменные", "Одно объявление сигнала и два использования"),
            ],
          },
          {
            id: "editor-hints",
            title: "Подсказки",
            blocks: [
              { html: "<p>Меню у каретки открывается при наборе префикса, после точки, в пустом слоте следующего поля и по Ctrl+Space. Уже записанное поле, например <code>signal</code> после принятия <code>false</code>, само меню не открывает; замена доступна, когда каретка стоит в его значении. В сравнивающем поле <code>operation</code> предлагает <code>Decider.Operation</code>, поле <code>logic</code> — <code>Decider.Logic</code>. <code>Signal.Meta</code> виден в левом операнде и на выходе ветки и не предлагается справа. Слот открывается одинаково после Enter, пробела, запятой и выбора подсказки. Пробел в строке, комментарии или уже записанном значении список не вызывает. Стрелки, Home и End двигают выбор. Enter и клик подставляют пункт. Тот же Enter, который только что открыл список, пункт не выбирает. Tab пункт не принимает. Escape закрывает список и не открывает его снова от прокрутки.</p>" },
              { html: "<p>Если каретка внутри записи с вложенными полями, под списком показывается превью имён полей без скобок. В документ вставляется исходный синтаксис со скобками.</p>" },
              { html: "<p>В поле кода Tab вставляет один символ табуляции, в том числе при открытом меню. Shift+Tab уходит к предыдущему элементу и символ не вставляет. Escape закрывает меню и оставляет обычные клавиши. Комментарий и строка подсказок не дают.</p>" },
            ],
          },
          {
            id: "editor-networks",
            title: "Имена сетей",
            blocks: [
              { html: "<p>Имя сети начинается с <code>red_</code> или <code>green_</code>. Новое имя своего цвета становится сетью, когда вы завершаете токен: Escape, клик вне поля или Tab. Отдельного пункта «Создать имя» нет. <code>red_new</code> и <code>green_new</code> — служебные действия подсказки: после выбора они сразу заменяются настоящим именем и сетью не остаются.</p>" },
              { html: "<p>Повтор того же имени — та же сеть. Имя вне порта сеть не создаёт. Ссылка подходящего цвета в порте создаёт сеть: <code>red_output: red_1</code> — красная, <code>green_input: green_1</code> — зелёная. Отдельной строки объявления сети нет. Если в старом тексте осталась строка <code>wire</code>, она сохраняется дословно, схема не запускается, и сообщение просит перейти к подключению порта.</p>" },
              { html: "<p>В колонке «Сети» у раскрытой сети перечислены подключённые блоки: клик открывает нужный раздел в «Коде» или «Событиях». Это же место показывает глобальные провода раздела и переходы к блокам других разделов, которые их используют.</p>" },
            ],
          },
          {
            id: "editor-keys",
            title: "Tab, Enter и Escape",
            blocks: [
              { html: "<p>Tab — отступ. Enter — выбрать подсказку, если меню открыто. Escape в меню подсказок только закрывает список. Escape над всплывающей подсказкой кнопки скрывает эту подсказку и не меняет документ.</p>" },
              { html: "<p>В поле схемы <code>(</code>, <code>[</code> и <code>{</code> дописывают пару, если такой закрывающей ещё нет сразу следом. Курсор остаётся между скобками. Строка, комментарий, незавершённый ввод с экранной клавиатуры и вставка готового фрагмента пару не добавляют. Повторный ввод поставленной закрывающей переходит через неё. Backspace между пустой такой парой удаляет обе скобки. Enter после законченного значения ставит запятую и отступ; внутри незавершённого значения, строки и комментария запятую не ставит. Enter внутри объекта массива продолжает его поля, а Enter после закрытого элемента добавляет следующий <code>{}</code>. В «Событиях» Enter продолжает текущий отступ и добавляет табуляцию после открывающей скобки.</p>" },
            ],
          },
          {
            id: "editor-format",
            title: "Форматирование",
            blocks: [
              { html: "<p>Форматирование — кнопка «Форматировать код» и сочетания ⌥⌘L на macOS, Ctrl+Alt+L на Windows и Linux. В «Событиях» кнопка и сочетание выравнивают отступы сценария и пробелы у заголовков блоков и условий. В «Коде» работает форматтер схемы. Поля известного типа встают в порядок каталога, комментарий остаётся при своём поле. Пока для типа не выбран свой режим, короткий вложенный объект до 80 символов остаётся в одну строку, более длинный раскрывается по полям. Выбранный в «Настройках» режим применяется ко всем таким объектам, в том числе без имени. Ширина телефона сама текст не переписывает и режим не выбирает. Визуальный перенос включается в «Настройках» и не меняет текст. Комментарий <code>//</code> не даёт остатку строки слиться с ним. Завершающая запятая без продолжения снимается, запятая между элементами остаётся. Пустой <code>{}</code> в массиве объектов конфигурации убирается; объект с комментарием и <code>state: {}</code> остаются. Незаконченный фрагмент не выбрасывается: точная соседняя декларация форматируется, хвост сохраняется. Повторный вызов не меняет уже отформатированный текст. Правка — один шаг отмены, каретка остаётся у того же места.</p>" },
              { example: "edit", caption: "Пример кнопок правки. Подсказка появляется при наведении и с клавиатуры. Нажатие не меняет текст." },
            ],
          },
          {
            id: "editor-history",
            title: "Отмена и повтор",
            blocks: [
              { html: "<p>«Отменить правку» и «Повторить правку» вызывают историю поля кода. Те же кнопки стоят в <a href=\"#editor-format\" data-doc-target=\"editor-format\">примере форматирования</a>; там нажатие текст не меняет. На macOS основные сочетания ⌘Z и ⇧⌘Z, на Windows и Linux — Ctrl+Z и Ctrl+Y. На Windows и Linux повтор также вызывается Ctrl+Shift+Z. Подсказка кнопки показывает сочетание этой системы.</p>" },
              { html: "<p>В поле кода это история редактора, а не отдельная отмена самого поля. В других полях страницы сочетание остаётся отменой браузера. Правка, вставка и форматирование — по одному шагу истории. Новая правка очищает хвост повтора. Отмена не двигает тик симуляции.</p>" },
            ],
          },
          {
            id: "editor-errors",
            title: "Ошибки и «К месту»",
            blocks: [
              { html: "<p>Ошибка, из-за которой схема не запускается, отмечается на участке, к которому она относится: значение, имя поля или повтор. Пропуск обязательного параметра отмечается на закрывающей скобке ) этого вызова и называется по имени. Несколько пропусков одного вызова стоят на одной скобке. Если такой скобки нет, остаётся отметка вставки, без чужого места. Если известно только место блока, список пишет «привязка к блоку» и ведёт «К блоку»: пунктир стоит на заголовке блока, номер строки выделен, а весь текст значением не подчёркивается. Ошибка документа не получает выдуманную точку. Пункт называет «Код» или «События», блок, путь поля, строку и столбец и объясняет, что допустимо.</p>" },
              { html: "<p>Без ошибок строка под кодом пишет короткий результат проверки или идущую проверку. Когда ошибки есть, на строке видно одно число; слова с количеством рядом не повторяются. Полный текст — в списке. Клик по строке открывает список уже с одной ошибки; стрелки и Enter выбирают пункт. Выбранный пункт заметен фоном, фокус с клавиатуры остаётся отдельным. «К месту» есть только у замечания с местом в текущем тексте: кнопка открывает нужное представление и ставит фокус. Значение выделяется. Пропуск ставит курсор перед ), не выделяя блок. «К блоку» ставит курсор и не выделяет весь текст. После правки старое место больше не используется. Остановка сценария без достоверного места пишет блок и фазу, если они известны, и не предлагает переход. Escape закрывает список и возвращает фокус на строку.</p>" },
              { example: "diagnostic", caption: "Пример строки под кодом. Список открывается здесь и не ведёт в редактор." },
              { html: "<p>После исправления маркер этой ошибки исчезает. Неизвестный путь вроде <code>SSignal</code> не переписывается сам: замените его на существующий путь, как в <a href=\"#problems-unknown\" data-doc-target=\"problems-unknown\">решении проблем</a>.</p>" },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Общие понятия",
    articles: [
      {
        slug: "networks",
        title: "Сети",
        lead: "Красный и зелёный провод — разные сети. Одинаковый сигнал от нескольких источников в одной сети складывается.",
        related: [{ target: "signals", label: "Сигналы" }],
        seeAlso: [
          { target: "operands-mask", label: "Маски цветов" },
          { target: "simulation-feedback", label: "Обратная связь" },
          { target: "network-screen", label: "Экран сетей" },
        ],
        sections: [
          {
            id: "networks-create",
            title: "Имена",
            blocks: [
              { html: "<p>Сеть создаётся именем в порте: <code>red_output: red_1</code> или <code>green_input: green_bus</code>. Суффикс — буквы, цифры и подчёркивания. Повтор имени означает ту же сеть. Цвет порта должен совпадать с цветом имени: красный выход не принимает <code>green_1</code>. <code>null</code> и пропущенный порт сеть не создают.</p>" },
              { html: "<p>Как завершить новое имя с клавиатуры, описано в <a href=\"#editor-networks\" data-doc-target=\"editor-networks\">редакторе</a>.</p>" },
            ],
          },
          {
            id: "networks-ports",
            title: "Подключение",
            blocks: [
              { html: "<p>У вычисляемого устройства четыре порта: <code>red_input</code>, <code>green_input</code>, <code>red_output</code>, <code>green_output</code>. Пропущенный порт и явный <code>null</code> означают «провода нет». Неподключённый выход в сеть ничего не пишет.</p>" },
              { html: "<p>Постоянный источник и хранилище входов не имеют: им доступны только выходы. Для простой передачи оставьте вход и выход на разных сетях. Общая сеть входа и выхода — уже обратная связь, она описана в <a href=\"#simulation-feedback\" data-doc-target=\"simulation-feedback\">симуляции</a>.</p>" },
              sample("quickStart", "Конфигурация · две сети", "Вход red_1 и выход red_2"),
              { html: "<p class=\"fl-docs__caption\">Полный запуск этого листинга — в <a href=\"#quick-start\" data-doc-target=\"quick-start\">первой схеме</a>.</p>" },
            ],
          },
          {
            id: "networks-colors",
            title: "Цвета",
            blocks: [
              { html: "<p>Красная и зелёная сети не сливаются от того, что устройство читает обе. Операнд сам выбирает, какой цвет читать. В примере ниже на красном входе signal-A = 2, на зелёном signal-A = 5. Операнд с обоими флагами получает 7 и на следующем шаге пишет их в <code>red_out</code>.</p>" },
              sample("colorSum", "Конфигурация · сумма цветов", "Чтение красного и зелёного signal-A"),
              { result: "Граница 0: red_1 signal-A = 2, green_1 signal-A = 5, red_out пуст. После одного шага red_out signal-A = 7." },
            ],
          },
          {
            id: "networks-reading",
            title: "Суммирование и чтение",
            blocks: [
              { html: "<p>В одной сети вклады с одним и тем же сигналом складываются. Два постоянных источника signal-A = 3 и signal-A = 7 дают <strong>signal-A = 10</strong> уже на границе 0. Нулевая сумма канал не хранит: 3 и −3 оставляют сеть без сигнала A, чтение этого канала даёт 0. В таблице запущенной схемы строка с итогом 0 остаётся, если вклады ненулевые и взаимно гасятся. Подпись вклада — раздел и индекс запуска, например <code>Test1.A1</code> +1 и <code>Test2.D2</code> −1. Индексы <code>A1</code>, <code>D2</code>, <code>C3</code> видны у объявления в коде только пока прогон открыт и в текст не записываются. Нажатие на вклад комбинатора выделяет значение его выходного порта в «Коде». Нажатие на вклад именованного блока открывает «События» его раздела и выделяет только имя в объявлении.</p>" },
              sample("networkSum", "Конфигурация · сумма в одной сети", "Два источника signal-A"),
              { result: "Граница 0: red_bus signal-A = 10." },
              sample("networkCancel", "Конфигурация · взаимное гашение", "signal-A = 3 и signal-A = −3"),
              { result: "Граница 0: чтение канала даёт 0, в таблице строка signal-A = 0." },
              { html: "<p>Отсутствующий обычный канал при сравнении и арифметике читается как 0. Это не то же самое, что незаданный операнд. Числа — знаковые 32-битные: переполнение оборачивается, дробная запись в конфигурации отклоняется.</p>" },
            ],
          },
        ],
      },
      {
        slug: "signals",
        title: "Сигналы",
        lead: "Канал сети — это сигнал и целое количество. Путь в тексте выбирает сигнал из каталога, а не свободную строку.",
        related: [{ target: "networks-reading", label: "Как читается канал" }],
        seeAlso: [{ target: "operands", label: "Операнды" }, { target: "problems-unknown", label: "Неизвестный путь" }],
        sections: [
          {
            id: "signals-catalog",
            title: "Каталог",
            blocks: [
              { html: "<p>Обычный сигнал записывается путём <code>Signal.Раздел.имя</code>. Виртуальные буквы лежат в <code>Signal.Signals</code>: <code>Signal.Signals.signal_A</code> — это игровой <code>signal-A</code>. Предметы логистики — в <code>Signal.Logistic</code>, например <code>Signal.Logistic.wooden_chest</code>. Подсказка редактора показывает оставшийся сегмент после точки.</p>" },
              { html: `<p>Состав путей взят из снимка ${CATALOG_VERSION}. Сигнал другого профиля в схеме base не предлагается. Опечатка вроде <code>SSignal</code> остаётся ошибкой, форматирование её не исправляет.</p>` },
            ],
          },
          {
            id: "signals-counts",
            title: "Количества",
            blocks: [
              { html: "<p>Пара «сигнал и количество» в постоянном источнике, хранилище и сценарии — тип <a href=\"#types-signal-count\" data-doc-target=\"types-signal-count\"><code>SignalCount</code></a>: <code>{ signal, constant }</code>. Фиксированная ветка сравнивающего похожа полями, но это <a href=\"#types-signal-output\" data-doc-target=\"types-signal-output\"><code>SignalOutput</code></a>: там допустимы другие сигналы. <code>constant</code> — целое в диапазоне 32-битного знакового числа. Ноль в итоге сети канал не создаёт. Отрицательное количество хранится.</p>" },
              { html: "<p>Один и тот же сигнал в одной сети складывается, разные сигналы остаются разными строками таблицы. Одинаковое игровое имя другого типа или качества — тоже отдельная строка: подпись показывает тип или качество. У единственного канала обычного качества подпись остаётся именем. В этих примерах качество не задаётся.</p>" },
            ],
          },
          {
            id: "signals-meta",
            title: "Метасигналы",
            blocks: [
              { html: "<p><code>Signal.Meta.signal_each</code>, <code>signal_everything</code> и <code>signal_anything</code> — режимы «каждый», «все» и «любой». Они не становятся каналом сети. В обычном первом примере они не нужны.</p>" },
              { html: "<p>У сравнивающего фиксированный выход с метасигналом — вариант <code>SignalOutput</code>: порядок <code>red</code>, <code>green</code>, <code>signal</code>, <code>constant</code>. Для <code>Each</code> количество без маски относится к каналам, которые отобрало условие. Смешанные метасигналы в одном условии и часть сочетаний отклоняются до запуска. Если диагностика говорит, что случай не поддержан, схема не считается «как в игре по умолчанию».</p>" },
            ],
          },
        ],
      },
      {
        slug: "operands",
        title: "Операнды и условия",
        lead: "Операнд — либо числовой OperandConst, либо сигнальный Operand с выбором цветов входа. Условие сравнивающего собирается из таких операндов.",
        related: [
          { target: "networks-colors", label: "Цвета сетей" },
          { target: "signals-counts", label: "Количества" },
        ],
        seeAlso: [{ target: "decider", label: "Сравнивающий" }, { target: "arithmetic", label: "Арифметический" }],
        sections: [
          {
            id: "operands-constant",
            title: "Константа",
            blocks: [
              { html: "<p>Числовой операнд — тип <a href=\"#types-operand-const\" data-doc-target=\"types-operand-const\"><code>OperandConst</code></a>, объект <code>{ constant: 5 }</code>. Поля <code>signal</code>, <code>red</code> и <code>green</code> в нём запрещены. Голое число <code>right_operand: 5</code> отклоняется. Строка, дробь и значение вне int32 тоже.</p>" },
              { html: "<p><code>null</code> означает «операнд не задан», а не ноль. В арифметическом незаданный обязательный операнд не создаёт выход. В сравнивающем условие с <code>null</code> ложно, но остаётся в выражении AND/OR.</p>" },
            ],
          },
          {
            id: "operands-signal",
            title: "Сигнал",
            blocks: [
              { html: "<p>Сигнальный операнд — тип <a href=\"#types-operand\" data-doc-target=\"types-operand\"><code>Operand</code></a>. Порядок полей: <code>red</code>, <code>green</code>, <code>signal</code>. Все три обязательны. Оба флага — логические <code>true</code> или <code>false</code>, не числа. Поле <code>constant</code> в этом объекте запрещено.</p>" },
            ],
          },
          {
            id: "operands-mask",
            title: "Маски",
            blocks: [
              { html: "<p>Флаги выбирают уже подключённые входы, а не создают провод. <code>red: true, green: false</code> читает только красный вход. Оба <code>true</code> складывают одноимённый канал двух цветов, как в <a href=\"#networks-colors\" data-doc-target=\"networks-colors\">примере цветов</a>. Оба <code>false</code> — пустой набор: обычный канал читается как 0. Левый и правый операнды выбирают маски независимо.</p>" },
            ],
          },
          {
            id: "operands-logic",
            title: "Связки",
            blocks: [
              { html: "<p>У сравнивающего каждое сравнение — элемент <code>conditions</code> типа <a href=\"#types-decider-condition\" data-doc-target=\"types-decider-condition\"><code>DeciderCondition</code></a>: <code>left_operand</code>, <code>right_operand</code> и <code>operation</code>. Со второго элемента обязательна связка <code>logic</code>: <code>Decider.Logic.AND</code> или <code>Decider.Logic.OR</code>. У первого связки нет. AND связывает теснее OR: <code>A &gt; 0 OR B &gt; 0 AND C &gt; 0</code> считается как <code>(A &gt; 0) OR ((B &gt; 0) AND (C &gt; 0))</code>.</p>" },
              { html: "<p>Сравнения: <code>GT</code> &gt;, <code>LT</code> &lt;, <code>EQ</code> =, <code>GTE</code> &gt;=, <code>LTE</code> &lt;=, <code>NEQ</code> !=. Строка <code>\"GT\"</code> и операция другого устройства не подходят. Рабочий пример связок — в <a href=\"#decider-logic\" data-doc-target=\"decider-logic\">сравнивающем</a>.</p>" },
            ],
          },
        ],
      },
      {
        slug: "types",
        title: "Типы объектов",
        lead: "Имена описывают форму объекта в тексте. Конструктор такого имени вызывать не нужно: пишется литерал с полями в указанном порядке.",
        related: [{ target: "operands", label: "Операнды" }, { target: "signals-counts", label: "Количества" }],
        seeAlso: [{ target: "decider", label: "Сравнивающий" }, { target: "constant", label: "Постоянный" }],
        sections: [
          {
            id: "types-overview",
            title: "Как читать имя",
            blocks: [
              { html: "<p>Редактор, подсказки и форматирование берут поля из одного каталога. Пропущенное поле не заполняется само, если у слота прямо не сказано иное. Выбор или двоеточие после имени объекта ставит <code>{}</code>, после массива — <code>[]</code>, после массива объектов — <code>[{}]</code>. У комбинаторов так открываются <code>signals</code>, <code>sections</code>, <code>conditions</code>, <code>when_true</code> и <code>when_false</code>. Уже набранная скобка не повторяется. Форматирование только переставляет уже написанные поля и не дописывает обязательные. Пустой <code>{}</code> без комментария убирается из массива этих объектов. Порт без записи и ветка <code>when_true</code> / <code>when_false</code> без записи означают <code>null</code>. Пропущенный целиком <code>run</code> означает <code>every_tick: true</code> и <code>input_changed: false</code>.</p>" },
              { html: "<p>Скобки объекта, массива и вызова задают границы блока, в том числе в незаконченном тексте. Имя и значение поля отмечаются отдельно. Если по полям нельзя выбрать один контракт или скобка не разобрана, редактор не подставляет тип наугад. Символы внутри строки и комментария границу не создают. Упоминание <code>Selector.Operation</code> в комментарии, строке или вложенном объекте не выбирает режим внешнего выбирающего: его задаёт поле <code>operation</code>.</p>" },
              { html: "<p>Одинаковые поля не делают типы одним. <code>Operand</code> читает вход, копирующий <code>SignalOutput</code> публикует сигнал. <code>SignalCount</code> — уже готовый канал без метасигналов, фиксированный <code>SignalOutput</code> — настройка ветки.</p>" },
            ],
          },
          {
            id: "types-operand",
            title: "Operand",
            blocks: [
              { html: "<p>Чтение сигнала. Порядок: <code>red</code>, <code>green</code>, <code>signal</code>. Все три обязательны, значений по умолчанию нет. Флаги — boolean, не числа и не строки. <code>signal</code> — константа сигнала. <code>constant</code> запрещён. Оба <code>false</code> допустимы: это пустой вход, а не пропущенный операнд.</p>" },
              { html: "<p>Пример: <code>{ red: true, green: false, signal: Signal.Signals.signal_A }</code>. У арифметического так можно записать любой операнд. У сравнивающего слева допустимы обычный сигнал и метасигналы, справа метасигнал нельзя. У лампы левый операнд — только этот тип, без <code>null</code>.</p>" },
            ],
          },
          {
            id: "types-operand-const",
            title: "OperandConst",
            blocks: [
              { html: "<p>Числовой операнд. Единственное поле <code>constant</code> обязательно. Это целое int32. <code>red</code>, <code>green</code> и <code>signal</code> запрещены. Значения по умолчанию нет. Голое число вместо объекта отклоняется.</p>" },
              { html: "<p>Пример: <code>{ constant: 5 }</code>. <code>null</code> — не этот тип, а отдельное «операнд не задан». У сравнивающего константа слева запрещена. Индекс выбирающего с одним <code>constant</code> — другой тип, <a href=\"#types-selector-index\" data-doc-target=\"types-selector-index\"><code>SelectorIndex</code></a>.</p>" },
            ],
          },
          {
            id: "types-signal-count",
            title: "SignalCount",
            blocks: [
              { html: "<p>Готовый канал. Порядок: <code>signal</code>, <code>constant</code>. Оба обязательны, цветовых флагов нет, метасигнал запрещён. <code>constant</code> — int32. Пропуск поля не становится нулём и не становится единицей.</p>" },
              { html: "<p>Пример: <code>{ signal: Signal.Signals.signal_A, constant: 12 }</code>. Так устроены элементы <code>signals</code> постоянного источника, <code>contents</code> хранилища и массив <code>signals</code> у выхода сценария. Дубли одного канала суммируются.</p>" },
            ],
          },
          {
            id: "types-signal-output",
            title: "SignalOutput",
            blocks: [
              { html: "<p>Один элемент <code>when_true</code> или <code>when_false</code>. Поле целиком имеет тип <code>SignalOutput[] | null</code>. Пустой массив и <code>null</code> ничего не публикуют. У элемента три варианта, их поля не смешивают у обычного сигнала.</p>" },
              { html: "<p>Фиксированный: <code>signal</code>, затем <code>constant</code>. Оба обязательны. Обычный сигнал либо <code>Each</code> без маски. Пример: <code>{ signal: Signal.Signals.signal_A, constant: 1 }</code>. Число 1 — частый пример, не подстановка при пропуске.</p>" },
              { html: "<p>Копирование: <code>red</code>, <code>green</code>, <code>signal</code>. Все три обязательны, <code>constant</code> нет. Пример: <code>{ red: true, green: false, signal: Signal.Signals.signal_A }</code>. Это не <code>Operand</code>: объект задаёт, откуда скопировать количество на выход.</p>" },
              { html: "<p>Маска и фиксированное количество для метасигнала: <code>red</code>, <code>green</code>, <code>signal</code>, <code>constant</code>. Все четыре обязательны. Пример: <code>{ red: true, green: false, signal: Signal.Meta.signal_everything, constant: 1 }</code>. Оба флага <code>false</code> оставляют пустой набор.</p>" },
            ],
          },
          {
            id: "types-decider-condition",
            title: "DeciderCondition",
            blocks: [
              { html: "<p>Элемент <code>conditions</code>. Порядок: <code>left_operand</code>, <code>right_operand</code>, <code>operation</code>, а со второго элемента ещё <code>logic</code>. У первого <code>logic</code> нет. Операция и связка не выбираются по умолчанию.</p>" },
              { html: "<p><code>left_operand</code> — <code>Operand | null</code>. <code>right_operand</code> — <code>Operand | OperandConst | null</code>. <code>operation</code> — <code>Decider.Operation</code>. <code>logic</code> — <code>Decider.Logic</code>.</p>" },
            ],
          },
          {
            id: "types-lamp-condition",
            title: "LampCondition",
            blocks: [
              { html: "<p>Единственное условие лампы. Порядок: <code>left_operand</code>, <code>right_operand</code>, <code>operation</code>. Связки <code>logic</code> нет. Слева только <code>Operand</code>, без константы и без <code>null</code>. Справа <code>Operand</code> или <code>OperandConst</code>. Операция — <code>Lamp.Operation</code>, без значения по умолчанию.</p>" },
            ],
          },
          {
            id: "types-selector-index",
            title: "SelectorIndex",
            blocks: [
              { html: "<p>Индекс режима <code>SELECT</code>. Либо только <code>constant</code> (int32, нумерация рангов с 0), либо только <code>signal</code>. Оба поля вместе и пустой объект отклоняются. Это не числовой операнд арифметического.</p>" },
              { html: "<p>Примеры: <code>{ constant: 0 }</code> и <code>{ signal: Signal.Signals.signal_A }</code>.</p>" },
            ],
          },
          {
            id: "types-signal-filter",
            title: "SignalFilter",
            blocks: [
              { html: "<p>Фильтр секции. Порядок: <code>signal</code>, <code>min</code>, <code>max</code>. Все три обязательны. <code>signal</code> — обычный сигнал, <code>min</code> — int32, <code>max</code> — int32 или <code>null</code>. В сеть пишется <code>min</code>. <code>max</code> выход не подменяет.</p>" },
              { html: "<p>Пример: <code>{ signal: Signal.Signals.signal_A, min: 5, max: null }</code>.</p>" },
            ],
          },
          {
            id: "types-constant-section",
            title: "ConstantSection",
            blocks: [
              { html: "<p>Элемент <code>sections</code>. Порядок: <code>active</code>, <code>filters</code>, <code>group</code>, <code>multiplier</code>. <code>active</code> — boolean, <code>multiplier</code> обязателен и поддержан только как число 1, <code>group</code> — <code>ConstantGroup</code> или <code>null</code>. При <code>group: null</code> нужен <code>filters</code> — массив <code>SignalFilter</code>. Вместе с объектом группы поле <code>filters</code> запрещено.</p>" },
            ],
          },
          {
            id: "types-constant-group",
            title: "ConstantGroup",
            blocks: [
              { html: "<p>Объект <code>Constant.Group</code>. Порядок: <code>name</code>, <code>filters</code>. Имя — непустая строка. <code>filters</code> — массив <code>SignalFilter</code>, в том числе пустой. Совпадение имён не объединяет группы.</p>" },
            ],
          },
          {
            id: "types-event-run",
            title: "EventRun",
            blocks: [
              { html: "<p>У событийного блока нет поля <code>run</code>. Если объявлен <code>main()</code>, он вызывается на каждом шаге.</p>" },
            ],
          },
          {
            id: "types-event-output",
            title: "EventOutput",
            blocks: [
              { html: "<p>Запись в сеть сценария идёт через <code>Network.&lt;имя&gt;.set</code>, <code>pulse</code> и <code>clear</code>. Методов <code>setOutput</code> и <code>this.pulse</code> нет.</p>" },
            ],
          },
          {
            id: "types-event-clear",
            title: "EventClear",
            blocks: [
              { html: "<p>Аргумент <code>clearOutput</code>. Порядок: <code>red</code>, <code>green</code>. Оба boolean обязательны. Поля <code>signals</code> нет.</p>" },
            ],
          },
          {
            id: "types-event-message",
            title: "EventMessage",
            blocks: [
              { html: "<p>Сообщение сценария. Порядок: <code>type</code>, <code>data</code>. <code>type</code> — непустая строка. <code>data</code> — JSON. Других полей нет.</p>" },
            ],
          },
          {
            id: "types-peers",
            title: "Peers",
            blocks: [
              { html: "<p>Объявление <code>peers</code>. Единственное поле <code>receiver</code> — ссылка на событийный блок этой схемы. Сеть в это поле не ставится.</p>" },
            ],
          },
        ],
      },
      {
        slug: "simulation",
        title: "Симуляция",
        lead: "Тик — граница опубликованных сетей. Постоянные источники видны сразу, вычисляемые устройства — со следующей границы.",
        related: [{ target: "networks-reading", label: "Чтение сети" }],
        seeAlso: [{ target: "quick-start-run", label: "Шаг первой схемы" }, { target: "debugger", label: "Отладчик" }],
        sections: [
          {
            id: "simulation-ticks",
            title: "Тики",
            blocks: [
              { html: "<p>Граница 0 собирает вклады, которые не ждут вычисления: постоянный источник и чтение хранилища. Арифметический, сравнивающий и выбирающий читают уже опубликованные входы и пишут выход на следующую границу. Лампа смотрит на ту же границу, которую читает, и сама в сеть не пишет.</p>" },
              { html: "<p>Правка текста снимает текущий прогон. Следующие «Запустить» и «Шаг» проверяют текст заново. Ошибочный текст не продолжает старый граф как актуальный.</p>" },
            ],
          },
          {
            id: "simulation-controls",
            title: "Запуск, пауза, шаг, назад и сброс",
            blocks: [
              { html: "<p>Пульт ниже — те же кнопки, что в редакторе. Номер тика стоит на своём фоне: для трёх цифр место уже есть, более длинное число сдвигает скорость и сброс влево и читается целиком. В примере скорость меняет только своё число, запуск переключает вид кнопки, а шаг, шаг назад и сброс меняют только номер тика примера.</p>" },
              { example: "toolbar", caption: "Пример пульта. Он не запускает схему и не меняет черновик." },
              { html: "<p>В редакторе «Запустить» публикует границу 0 и повторяет шаг, пока вы не нажмёте «Приостановить». Скорость — 1, 2, 4 или 10 тиков в секунду и задаёт только паузу между шагами. «Шаг» без прогона открывает границу 0, при открытом прогоне делает один шаг. «Сброс» снимает прогон: тик снова «—», значения и индексы исчезают. Пока идёт автоматический ход или ещё не закончился шаг, «Сброс» недоступен. На паузе индексы остаются. Следующий «Шаг» снова открывает границу 0. «Шаг назад» восстанавливает предыдущий снимок и не меняет текст. Первая содержательная правка очищает прогон так же, как «Сброс». На отладчике «Сброс» по-прежнему возвращает расчёт на границу 0.</p>" },
            ],
          },
          {
            id: "simulation-feedback",
            title: "Обратная связь",
            blocks: [
              { html: "<p>Если выход подключён к входу той же сети, устройство на каждом шаге читает прошлый вклад и пишет новый. Задержки «внутри провода» нет: сеть обновляется границей тика. Счётчик ниже прибавляет 1 к signal-A в <code>green_count</code>. На границе 0 канала нет. После одного шага signal-A = 1, после трёх шагов <strong>signal-A = 3</strong>.</p>" },
              sample("feedback", "Конфигурация · обратная связь", "signal-A увеличивается на 1 каждый шаг"),
              { result: "Граница 0: канала signal-A нет. Шаг 1: signal-A = 1. Шаг 3: signal-A = 3." },
              { note: { title: "Количество растёт", html: "Так и задумано, пока выход возвращается во вход. Для одноразовой передачи используйте отдельную выходную сеть, как в <a href=\"#networks-ports\" data-doc-target=\"networks-ports\">подключении</a>." } },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Комбинаторы",
    articles: [
      {
        slug: "constant",
        title: "Постоянный комбинатор",
        lead: "Источник заданных количеств. Вклад есть уже на границе 0 и не накапливается на следующих шагах.",
        related: [
          { target: "networks-ports", label: "Подключение к сетям" },
          { target: "signals-counts", label: "Количества" },
          { target: "simulation-ticks", label: "Граница 0" },
        ],
        seeAlso: [{ target: "quick-start", label: "Первая схема" }, { target: "storage", label: "Хранилище" }],
        sections: [
          {
            id: "constant-role",
            title: "Параметры",
            blocks: [
              { html: "<p><code>enabled</code> обязателен и должен быть логическим значением. <code>signals</code> — массив <a href=\"#types-signal-count\" data-doc-target=\"types-signal-count\"><code>SignalCount</code></a>. Вместо него можно задать <code>sections</code> — массив <a href=\"#types-constant-section\" data-doc-target=\"types-constant-section\"><code>ConstantSection</code></a>. Входы указывать нельзя. Выходы можно опустить, тогда источник никуда не пишет. Форматирование ставит поля <code>SignalCount</code> и <code>SignalFilter</code> в порядок каталога и убирает пустой <code>{}</code> из <code>signals</code>, <code>sections</code> и <code>filters</code>. Границы этих объектов берутся из скобок вызова; неизвестной скобке тип не приписывается.</p>" },
              { html: "<p><code>enabled: false</code> оставляет выход пустым, даже если список сигналов заполнен. Группа фильтров — <a href=\"#types-constant-group\" data-doc-target=\"types-constant-group\"><code>ConstantGroup</code></a>, элемент списка — <a href=\"#types-signal-filter\" data-doc-target=\"types-signal-filter\"><code>SignalFilter</code></a>. Множитель секции поддержан только как число 1; другое число отклоняется до запуска.</p>" },
            ],
          },
          {
            id: "constant-example",
            title: "Пример",
            blocks: [
              sample("constantHold", "Конфигурация · постоянный", "signal-A = 12 на границе 0 и после шага"),
              { result: "Граница 0 и граница 1: red_1 signal-A = 12." },
              sample("constantOff", "Конфигурация · выключенный источник", "enabled: false не пишет signal-A"),
              { result: "Граница 0: сигнала signal-A нет." },
            ],
          },
          {
            id: "constant-limits",
            title: "Ошибки",
            blocks: [
              { error: { title: "Неполная пара сигнала", html: "В <code>signals</code> нужны и <code>signal</code>, и <code>constant</code>. Метасигнал в этом списке нельзя. Неизвестный путь блокирует запуск." } },
            ],
          },
        ],
      },
      {
        slug: "arithmetic",
        title: "Арифметический комбинатор",
        lead: "Одна операция над двумя операндами и один выходной сигнал. Результат появляется на следующей границе.",
        related: [
          { target: "operands", label: "Операнды" },
          { target: "networks-colors", label: "Маска цветов" },
          { target: "simulation-ticks", label: "Задержка тика" },
        ],
        seeAlso: [{ target: "simulation-feedback", label: "Обратная связь" }, { target: "decider", label: "Сравнивающий" }],
        sections: [
          {
            id: "arithmetic-operation",
            title: "Операция и выход",
            blocks: [
              { html: "<p><code>left_operand</code> и <code>right_operand</code> имеют тип <code>Operand | OperandConst | null</code>. Оба операнда читают вход или берут число; правила полей — в <a href=\"#types-operand\" data-doc-target=\"types-operand\">Operand</a> и <a href=\"#types-operand-const\" data-doc-target=\"types-operand-const\">OperandConst</a>. Пустой объект в этом слоте не называется одним из двух типов, пока поля его не выберут.</p>" },
              { html: "<p><code>operation</code> — константа <code>Arithmetic.Operation</code>: <code>SUM</code> +, <code>SUB</code> −, <code>MUL</code> *, <code>DIV</code> /, <code>MOD</code> %, <code>POW</code> ^, <code>SHL</code> &lt;&lt;, <code>SHR</code> &gt;&gt;, <code>AND</code>, <code>OR</code>, <code>XOR</code>. Строка <code>\"SUM\"</code> не подходит. Значение по умолчанию не подставляется.</p>" },
              { html: "<p><code>return</code> выбирает сигнал, в который записывается число. Если выходной сигнал не задан или оба выходных порта пусты, в сети ничего не появляется. Деление на ноль не публикует следующую границу.</p>" },
            ],
          },
          {
            id: "arithmetic-example",
            title: "Пример",
            blocks: [
              { html: "<p>Постоянный пишет signal-A = 10 в <code>red_1</code>. Арифметический прибавляет 2 и пишет signal-A в <code>green_1</code>. На границе 0 зелёная сеть пуста.</p>" },
              sample("arithmeticSum", "Конфигурация · сложение", "signal-A + 2"),
              { result: "Граница 0: red_1 signal-A = 10, в green_1 сигнала A нет. После одного шага green_1 signal-A = 12." },
            ],
          },
          {
            id: "arithmetic-limits",
            title: "Ошибки",
            blocks: [
              { error: { title: "Операнд не объект", html: "Пишите <code>{ constant: 2 }</code>, а не число 2. У сигнального операнда укажите оба флага. Общие правила — в <a href=\"#operands\" data-doc-target=\"operands\">операндах</a>." } },
            ],
          },
        ],
      },
      {
        slug: "decider",
        title: "Сравнивающий комбинатор",
        lead: "Проверяет условие и публикует одну из веток: when_true или when_false. Количество в ветке либо фиксированное, либо скопированное со входа.",
        related: [
          { target: "networks-ports", label: "Подключение к сетям" },
          { target: "operands-logic", label: "Связки AND и OR" },
          { target: "simulation-feedback", label: "Обратная связь" },
        ],
        seeAlso: [{ target: "quick-start", label: "Первая схема" }, { target: "problems-decider", label: "Неполный выход" }],
        sections: [
          {
            id: "decider-fixed",
            title: "Фиксированное количество",
            blocks: [
              { html: "<p><code>when_true</code> и <code>when_false</code> — <code>SignalOutput[] | null</code>. Фиксированный выход обычного сигнала — вариант с порядком <code>signal</code>, <code>constant</code>. Число не обязано быть единицей и не читается со входа. Цветовые флаги в эту пару не добавляют. Полное описание вариантов — в <a href=\"#types-signal-output\" data-doc-target=\"types-signal-output\">SignalOutput</a>. Элемент массива получает этот тип по месту в вызове, а не по похожим полям операнда.</p>" },
              { html: "<p>В первой схеме вход <code>red_1</code> несёт signal-A = 12, выход <code>red_2</code> при A &gt; 0 получает signal-A = 1. Это не копия двенадцати.</p>" },
              sample("quickStart", "Конфигурация · фиксированный выход", "when_true с constant: 1"),
              { result: "После одного шага red_2 signal-A = 1 при signal-A = 12 на входе." },
            ],
          },
          {
            id: "decider-copy",
            title: "Копирование количества",
            blocks: [
              { html: "<p>Копия — <code>{ red, green, signal }</code>. <code>red: true</code> берёт красный вход, <code>green: false</code> зелёный не берёт. Копируется количество названного сигнала, а не того, который сделал условие истинным. Оба цвета складывают одноимённые вклады. Поля <code>constant</code> в этой форме нет. Форматирование ставит уже написанные поля элемента <code>when_true</code> и <code>when_false</code> в этот порядок и не дописывает пропущенные.</p>" },
              sample("deciderCopy", "Конфигурация · копирование", "signal-A с красного входа в red_2"),
              { result: "После одного шага red_2 signal-A = 12." },
              { html: "<p class=\"fl-docs__caption\">Фрагмент <code>{ red, green, signal }</code> стоит внутри <code>Decider</code>. Сам по себе он схемой не является.</p>" },
            ],
          },
          {
            id: "decider-logic",
            title: "AND и OR",
            blocks: [
              { html: "<p>В примере на входе signal-A = 1 и signal-C = 1, сигнала B нет. Условие <code>A &gt; 0 OR B &gt; 0 AND C &gt; 0</code> истинно за счёт A. На следующем шаге <code>red_2</code> получает signal-D = 1.</p>" },
              sample("deciderAnd", "Конфигурация · AND и OR", "A &gt; 0 OR B &gt; 0 AND C &gt; 0"),
              { result: "После одного шага red_2 signal-D = 1." },
            ],
          },
          {
            id: "decider-branches",
            title: "Ветки when_true и when_false",
            blocks: [
              { html: "<p>Для обычного условия истинна одна ветка. <code>when_true</code> публикуется, когда всё выражение истинно, <code>when_false</code> — когда ложно. Пустая ветка и пропущенная ветка ничего не пишут. В примере A = 3 не больше 10, поэтому выходит signal-B = 2.</p>" },
              sample("deciderElse", "Конфигурация · ложная ветка", "A &gt; 10 ложно, when_false пишет 2"),
              { result: "Граница 0: red_1 signal-A = 3, в red_2 сигнала B нет. После одного шага red_2 signal-B = 2." },
              { html: "<p>Вход и выход здесь разные сети. Если соединить их в одну, количество может начать расти: см. <a href=\"#simulation-feedback\" data-doc-target=\"simulation-feedback\">обратную связь</a>.</p>" },
            ],
          },
          {
            id: "decider-errors",
            title: "Частые ошибки",
            blocks: [
              { error: { title: "Одного поля signal недостаточно", html: "Выберите один режим: <code>{ signal, constant }</code> либо <code>{ red, green, signal }</code>. Запись <code>{ signal }</code> блокирует запуск. Исправленные формы — выше." } },
              sample("brokenOutput", "Ошибка · неполный выход", "Неполная настройка when_true"),
              { html: "<p class=\"fl-docs__caption\">Этот фрагмент намеренно неверный. Диагностика — <code>invalid-output</code>, прогон не создаётся.</p>" },
              { html: "<p>Если условие ложно и заполнена только <code>when_true</code>, выходной сети сигнал не появляется. Если копируется сигнал, которого на выбранном входе нет, канала тоже нет. Оба случая разобраны в <a href=\"#problems-empty\" data-doc-target=\"problems-empty\">решении проблем</a>.</p>" },
            ],
          },
        ],
      },
      {
        slug: "selector",
        title: "Выбирающий комбинатор",
        lead: "Читает сумму красного и зелёного входов и на следующей границе публикует результат выбранного режима.",
        related: [
          { target: "networks-reading", label: "Сумма входов" },
          { target: "simulation-ticks", label: "Следующая граница" },
        ],
        seeAlso: [{ target: "examples", label: "Готовые примеры" }],
        sections: [
          {
            id: "selector-count",
            title: "Число каналов",
            blocks: [
              { html: "<p><code>Selector.Operation.COUNT</code> требует обычный <code>signal</code> и пишет в него число присутствующих каналов, а не сумму количеств. Ноль канал не создаёт. На входе signal-A = 100 и signal-B = −2 — это два канала. Объект <code>index</code> — <a href=\"#types-selector-index\" data-doc-target=\"types-selector-index\"><code>SelectorIndex</code></a> только в режиме выбора; чужая скобка этим типом не называется.</p>" },
              sample("selectorCount", "Конфигурация · count", "Два канала во входе, signal-C на выходе"),
              { result: "Граница 0: red_items signal-A = 100 и signal-B = −2, red_count пуст. После одного шага red_count signal-C = 2." },
            ],
          },
          {
            id: "selector-select",
            title: "Выбор по индексу",
            blocks: [
              { html: "<p><code>SELECT</code> требует <code>sort</code> (<code>DESC</code> или <code>ASC</code>), <code>index</code> типа <a href=\"#types-selector-index\" data-doc-target=\"types-selector-index\"><code>SelectorIndex</code></a> и <code>compare</code>. Ранг 0 — первый в выбранном порядке. Один сигнал при индексе 0 проходит на выход со своим количеством.</p>" },
              sample("selectorPick", "Конфигурация · select", "Единственный signal-A, индекс 0"),
              { result: "Граница 0: red_2 пуст. После одного шага red_2 signal-A = 5." },
            ],
          },
          {
            id: "selector-limits",
            title: "Ограничения",
            blocks: [
              { html: "<p>Два канала с одинаковым количеством в <code>SELECT</code> дают неподдержанный случай, прогон такого шага не утверждается. Индекс вне диапазона при нескольких сигналах оставляет выход пустым. <code>RANDOM</code> с интервалом 0 отклоняется до прогона. Режимы качества доступны в профиле space-age, не в обычном base. <code>stack-size</code> и <code>rocket-capacity</code> не делают предмет из жидкости или виртуального сигнала. Режим <code>TIME</code> читает контекст мира схемы, а не часы компьютера.</p>" },
              { html: "<p>Это правила модели. Совпадение с игрой не заявлено: см. <a href=\"#compatibility\" data-doc-target=\"compatibility\">совместимость</a>.</p>" },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Устройства, события и готовые сущности",
    articles: [
      {
        slug: "event",
        title: "Событийный комбинатор",
        lead: "Сценарий на экране «События» идёт в общем прогоне со схемой. Прямая страница сценария остаётся отдельным стендом. Блок не входит в игру.",
        related: [{ target: "simulation-controls", label: "Шаг в редакторе" }, { target: "compatibility", label: "Не игровое устройство" }],
        seeAlso: [
          { href: "../event/index.html", label: "Страница сценария" },
          { target: "examples", label: "Список примеров" },
        ],
        sections: [
          {
            id: "event-editor",
            title: "Редактор события",
            blocks: [
              { html: "<p>В редакторе «Код», «Сети» и «События» меняют содержимое той же страницы: текст схемы, таблицу сигналов и сценарий. Адрес не меняется. Пуск, пауза, шаг, сброс и номер тика общие для схемы и сценария. Таблица показывает один опубликованный снимок. Прямая страница <a href=\"../event/index.html\">сценария</a> остаётся отдельным стендом и этот прогон не ведёт. Пустой проект и «Очистить проект» уже открывают «События» с заготовкой <code>Block { main() }</code>. Новый сценарий раздела — именованные блоки <code>Имя { ... }</code>. «Создать сценарий» вставляет ту же заготовку и не пишет <code>event … = new EventCombinator</code> в текст схемы. В шапке поля остаётся выбор блока. Адреса, <code>public</code> и ящик описаны в разделе <a href=\"#event-addresses\" data-doc-target=\"event-addresses\">«Адреса, поля и сообщения»</a>. Сводки «Читает из / Пишет в», кнопок «Подключения» и «Пример» и меню ⋯ нет. «Настройки блока» видны только у старой декларации <code>event</code>.</p>" },
              { html: "<p>На уровне блока подсказки вставляют <code>before()</code> и <code>after()</code> со скобками и отступом. В теле этих фаз набор <code>Netw</code>, <code>Sig</code> или <code>thi</code> открывает меню до точки. <code>signal_a</code> после <code>Signal.Signals.</code> заменяется на <code>signal_A</code>. <code>if</code> и <code>for</code> вставляют заготовку со скобками и отступом. После <code>this.</code> выбор метода этого блока вставляет вызов, каретка остаётся между скобками. Введённое имя можно дополнить до метода, внутреннего или публичного поля. После <code>Signal.</code> открывается каталог сигналов. У методов сети и API подставляются круглые скобки. Ошибочный путь к сигналу подчёркивается; пояснение появляется под редактором. Пропущенный обязательный аргумент известного вызова тоже подчёркивается до запуска: <code>get()</code> называет <code>signal</code>, <code>pulse(signal)</code> — <code>value</code>. <code>set(signal)</code>, <code>clear()</code> и <code>pulse(signal, 10)</code> ошибки не дают. После <code>Network.</code> подсказка предлагает существующие провода раздела и «Создать сеть». Созданная сеть сразу есть и в схеме, и в сценарии: в сценарии это <code>Network.green_1</code>, в схеме — <code>green_1</code>. Методы провода: <code>get(signal)</code> возвращает значение или <code>0</code>, <code>read()</code> — снимок сигналов, <code>set(signal, value = 1)</code> — удерживаемый вклад сценария. Вызов <code>set(signal)</code> записывает 1, <code>pulse(signal, value, duration)</code> — временный вклад, <code>clear()</code> снимает только вклад этого сценария. Старый черновик без отдельного списка сетей собирает провода из схемы и привязок. Проект с несколькими декларациями <code>event</code> открывает каждый исходник, привязки, <code>state</code> и <code>run</code>; текст схемы при этом не переписывается.</p>" },
              { html: "<p>На прямой странице «Настройки и подключения» и «Состояние, сообщения и снимок» держат «Выполнять каждый тик», «Выполнять при изменении входов», начальное состояние JSON и лимит исполнителя в миллисекундах. Лимит — сколько хост ждёт ответ Worker. Это не длительность виртуального тика. Вход и выход одного цвета на стенде смотрят в одну сеть. Поле <code>run</code> в конфигурации блока — <a href=\"#types-event-run\" data-doc-target=\"types-event-run\"><code>EventRun</code></a>. Выход из сценария — <a href=\"#types-event-output\" data-doc-target=\"types-event-output\"><code>EventOutput</code></a>, очистка — <a href=\"#types-event-clear\" data-doc-target=\"types-event-clear\"><code>EventClear</code></a>, сообщение — <a href=\"#types-event-message\" data-doc-target=\"types-event-message\"><code>EventMessage</code></a>.</p>" },
            ],
          },
          {
            id: "event-example",
            title: "Запуск Arrival",
            blocks: [
              { html: "<p>Вставьте блок на вкладке «События». Здесь используется <code>red_1</code> из стартовой схемы. На первом тике <code>after()</code> выставляет <code>arrived</code> и назначает запись в сеть на следующий тик.</p>" },
              { language: "javascript", text: ARRIVAL_SOURCE, caption: "JavaScript · Arrival", label: "Сценарий Arrival" },
              { result: "Тик 1: arrived = true. Тик 2: в red_1 появляется A = 1." },
            ],
          },
          {
            id: "event-boundary",
            title: "Граница чтения и граница выдачи",
            blocks: [
              { html: "<p>В именованных блоках <code>this.tick</code> — номер текущего шага. <code>before()</code> читает входы до расчёта схемы, <code>after()</code> — итог этого расчёта. Запись через <code>Network</code> из обеих фаз попадает во вход следующего шага.</p>" },
              { html: "<p><code>before()</code> и <code>after()</code> на шаге к границе 10 получают <code>this.tick === 10</code>. Запись сигнала из обеих фаз не входит в границу 10 и становится входом шага к границе 11. Комбинатор читает уже отложенную запись и публикует свой выход на границе 11. <code>after()</code> на границе 10 этого выхода ещё не видит.</p>" },
              { html: "<p>Обычный комбинатор читает ту же опубликованную границу и пишет свою следующую. Если сценарий выдал signal-C на границе 1, сравнивающий увидит его при чтении этой границы и покажет свой выход на границе 2.</p>" },
            ],
          },
          {
            id: "event-addresses",
            title: "Адреса, поля и сообщения",
            blocks: [
              { html: "<p>Блок того же раздела — <code>self.Watch</code>. Блок другого раздела — <code>Test2.Inbox</code>. Имя папки в адрес не входит. Поле <code>public stamp</code> читается снимком начала тика: на тике 5 чужой блок ещё видит значение конца тика 4. Поле без <code>public</code> снаружи закрыто. Своё <code>this.&lt;поле&gt;</code> в том же тике уже содержит запись этого шага. Из метода именованного блока <code>this.state</code> недоступен.</p>" },
              { html: "<p><code>this.send</code> копирует сообщение и доставляет его на следующий тик. На тике 5 получатель читает его через <code>getNew()</code> и <code>getAll()</code>. Повтор в том же тике возвращает те же объекты. На тике 6 <code>getNew()</code> равен null, <code>getAll()</code> пуст, <code>getLast()</code> хранит последнее доставленное. Подсказки каретки называют их «последнее новое», «все новые за тик» и «последнее за прогон».</p>" },
              { html: "<p>На одном тике таблица показывает итог сигнала и вклады. Вклад +1 блока <code>Test1.A1</code> и вклад −1 блока <code>Test2.D2</code> дают строку 0. Те же индексы стоят у объявлений в коде, пока прогон открыт.</p>" },
            ],
          },
          {
            id: "event-phases",
            title: "Фазы до и после расчёта",
            blocks: [
              { html: "<p>В «Код» вставьте арифметический комбинатор: он читает <code>signal-A</code> сети <code>green_1</code>, умножает количество на 2 и пишет <code>signal-B</code> в ту же сеть. В «События» вставьте блок <code>Feed</code>. Кнопка «Шаг» общего редактора двигает схему и сценарий вместе.</p>" },
              { html: "<p>На шаге к границе 10 <code>before()</code> записывает <code>signal-A = 1</code>, <code>after()</code> записывает <code>signal-C = 7</code> и читает <code>signal-B</code>. Эти записи не входят в границу 10: каналов ещё нет, <code>state.b</code> равно 0. На границе 11 видны signal-A = 1, signal-B = 2 и signal-C = 7, а <code>after()</code> читает B = 2. Фазы вызываются и тогда, когда вход схемы не менялся. «Шаг назад» к границе 10 снова прячет три канала и возвращает <code>state.b</code> к 0; следующий шаг возвращает границу 11. У игрового комбинатора таких фаз нет, его собственная задержка на одну границу остаётся.</p>" },
              sample("phaseScale", "Конфигурация · удвоение A", "signal-A на green_1 умножается на 2 и пишется как signal-B"),
              { language: "javascript", text: PHASE_SOURCE, caption: "JavaScript · фазы тика 10", label: "Сценарий фаз before и after, только для чтения" },
              { result: "Граница 10: каналов signal-A, signal-B и signal-C нет, state.b = 0. Граница 11: signal-A = 1, signal-B = 2, signal-C = 7, state.b = 2." },
            ],
          },
          {
            id: "event-pulse-hold",
            title: "Импульс и удержание",
            blocks: [
              { html: "<p><code>Network.red_1.pulse(signal, value)</code> добавляет вклад на один тик. Третий аргумент задаёт его длительность. <code>set(signal, value = 1)</code> удерживает значение до новой записи. Вызов <code>Network.red_1.set(signal)</code> записывает 1, а <code>clear()</code> снимает вклады блока на этой сети. Запись из <code>before()</code> или <code>after()</code> действует со следующего тика.</p>" },
            ],
          },
          {
            id: "event-two-stations",
            title: "Две станции",
            blocks: [
              { html: "<p>Вставьте схему на вкладке «Код», а блок <code>Dispatcher</code> — на вкладке «События». Диспетчер выбирает готовую станцию по сигналу A на <code>green_ready_a</code> или <code>green_ready_b</code>. Перенесите A на второй провод, чтобы проверить станцию B.</p>" },
              { html: "<p>На тике 1 блок замечает сигнал C и назначает короткий импульс B. На тике 14 назначается импульс A. После появления T на тике 20 блок ждёт до тика 25 и выдаёт импульс C.</p>" },
              sample("twoStations", "Конфигурация · две станции", "Готовность A, счётчик до сигнала T и наблюдатели выбора"),
              { language: "javascript", text: DISPATCHER_SOURCE, caption: "JavaScript · выбор станции", label: "Сценарий двух станций" },
              { result: "Тик 2: C в red_pick_a, B в green_seen_a, импульс B в red_4. Тик 15: импульс A в green_2. Тик 25: импульс C в red_7." },
            ],
          },
          {
            id: "event-limits",
            title: "Ограничения",
            blocks: [
              { html: "<p>Событийный блок не заменяет четыре игровых комбинатора и не моделирует поезд: присутствие в этом примере задано сигналом T из схемы. Прямая страница сценария не делит прогон с редактором. <code>Network.&lt;имя&gt;</code> читает и пишет провод общего каталога раздела. Чтение и запись идут через <code>Network.&lt;имя&gt;</code>. Неизвестное имя сети не публикует шаг.</p>" },
            ],
          },
        ],
      },
      {
        slug: "event-entities",
        title: "Готовые событийные сущности",
        lead: "Именованные блоки для вкладки «События» в редакторе схемы.",
        related: [{ target: "event", label: "Событийный комбинатор" }],
        seeAlso: [
          { target: "event-entity-station", label: "Станция" },
          { target: "event-entity-train", label: "Поезд" },
          { target: "storage", label: "Хранилище" },
          { target: "lamp", label: "Лампа" },
        ],
        sections: [
          {
            id: "event-entities-start",
            title: "Как запустить",
            blocks: [
              { html: '<p>Откройте «События», вставьте нужный блок и нажмите «Шаг». Примеры используют <code>red_1</code>. Если этой сети ещё нет, создайте её из подсказки после <code>Network.</code>. Первый «Шаг» открывает прогон на границе 0. Следующие шаги вызывают фазы событий.</p>' },
            ],
          },
          {
            id: "event-entity-limits",
            title: "Условия модели",
            blocks: [
              { html: "<p>Время прибытия, отправления и изменения груза задаёт код примеров. Лампа хранит результат проверки в публичном поле. Публичные поля доступны другим блокам по адресу раздела и имени блока.</p>" },
            ],
          },
        ],
      },
      {
        slug: "event-entity-station",
        title: "Станция",
        lead: "Подаёт сигнал T, пока условный поезд на станции.",
        related: [{ target: "event-entities-start", label: "Как запустить" }],
        sections: [{
          id: "station-scenario",
          title: "Присутствие поезда",
          blocks: [
            { html: "<p><code>after()</code> записывает вклад в <code>red_1</code> на тике 2 и снимает на тике 6. Каждая запись появляется в сети на следующем тике.</p>" },
            { language: "javascript", text: STATION_SOURCE, caption: "JavaScript · сценарий станции", label: "Сценарий станции" },
            { result: "Тики 0–2: сигнала T нет. Тики 3–6: T = 1. С тика 7 сигнал снят." },
          ],
        }],
      },
      {
        slug: "event-entity-train",
        title: "Поезд",
        lead: "Чередует стоянку и движение. Публичное поле position хранит текущую фазу.",
        related: [{ target: "event-entities-start", label: "Как запустить" }],
        sections: [{
          id: "train-scenario",
          title: "Стоянка и движение",
          blocks: [
            { html: "<p>Стоянка длится три тика, движение — четыре. Поле <code>until</code> задаёт следующую смену фазы. Вклад в <code>red_1</code> обновляется через тик после записи.</p>" },
            { language: "javascript", text: TRAIN_SOURCE, caption: "JavaScript · сценарий поезда", label: "Сценарий поезда" },
            { result: "T = 1 на тиках 2–3 и 8–10. На тиках 4–7 и 11 сигнал отсутствует." },
          ],
        }, {
          id: "train-interrupts",
          title: "Поезда с прерываниями",
          blocks: [
            { html: '<p>Скачайте проект «Поезда с прерываниями» со <a href="../examples/index.html">страницы примеров</a> и откройте его в редакторе через «Меню» → «Загрузить». В глобальном разделе Railway откройте «События». TrainOne и TrainTwo — отдельные классы со своими настройками и состоянием <code>train</code>. TrainStops задаёт общие остановки.</p>' },
            { html: '<p>В разделе Orders постоянный комбинатор даёт заявку на железные плиты в <code>green_train_request</code>. Пустой состав выбирает свободную погрузку с совпадающим сигналом груза. Загруженный состав выбирает разгрузку для своего груза. Топливо ниже 20 или занятость всех подходящих остановок отправляют поезд в депо, если там есть место.</p>' },
            { html: '<p><code>travelTicks</code> задаёт время в пути, <code>waitTicks</code> — время обслуживания остановки. Во время стоянки груз постепенно достигает вместимости или уменьшается до нуля. В <code>green_train_status</code> сигнал остановки равен 2 для поезда в пути и 1 для поезда на месте. Положительный сигнал той же остановки в <code>red_train_busy</code> закрывает её для новых отправлений.</p>' },
            { result: "На тике 2 TrainOne отправляется за железными плитами, а TrainTwo — за топливом. На тике 6 оба прибывают, на тике 9 TrainOne полностью загружен." },
          ],
        }],
      },
      {
        slug: "storage",
        title: "Хранилище",
        lead: "Публикует количество железных плит из публичного поля amount.",
        related: [{ target: "event-entities-start", label: "Как запустить" }],
        sections: [{
          id: "event-entity-storage",
          title: "Поставка и расход",
          blocks: [
            { html: "<p>На тике 3 поставка добавляет 40 плит. На тике 6 расход убирает 60. Сеть <code>red_1</code> получает новое количество через тик после записи.</p>" },
            { language: "javascript", text: STORAGE_SOURCE, caption: "JavaScript · сценарий хранилища", label: "Сценарий хранилища" },
            { result: "Тики 2–3: 100 плит. Тики 4–6: 140 плит. С тика 7: 80 плит." },
          ],
        }],
      },
      {
        slug: "lamp",
        title: "Лампа",
        lead: "Проверяет сигнал A и сохраняет состояние в публичном поле lit.",
        related: [{ target: "event-entities-start", label: "Как запустить" }],
        sections: [{
          id: "event-entity-lamp",
          title: "Условие включения",
          blocks: [
            { html: "<p>В «Код» подайте <code>signal-A = 4</code> на <code>red_1</code> постоянным комбинатором. В «События» вставьте блок и нажмите «Шаг». В <code>after()</code> лампа читает итог расчёта текущего тика. Другой блок читает состояние как <code>self.Lamp.lit</code>.</p>" },
            sample("lampInput", "Конфигурация · сигнал для лампы", "Постоянный signal-A = 4 на red_1"),
            { language: "javascript", text: LAMP_SOURCE, caption: "JavaScript · сценарий лампы", label: "Сценарий лампы" },
            { result: "Граница 0: red_1 signal-A = 4, поле lit равно false. После шага к границе 1 поле lit равно true." },
          ],
        }],
      },
    ],
  },
  {
    title: "Работа со схемой",
    articles: [
      {
        slug: "project",
        title: "Файл схемы",
        lead: "Страница схемы сохраняет определение в браузере, импортирует файл и экспортирует его. Импорт не запускает симуляцию.",
        related: [{ target: "editor-input", label: "Черновик редактора" }],
        seeAlso: [{ href: "../project/index.html", label: "Страница схемы" }],
        sections: [
          {
            id: "project-save",
            title: "Сохранение",
            blocks: [
              { html: "<p>Откройте <a href=\"../project/index.html\">схему</a>. Сохранение пишет определение в локальное хранилище этого браузера. Файл хранит идентификаторы сетей и устройств, сигналы, качество, профиль и текст сценария. Черновик поля кода в редакторе в этот файл сам не входит.</p>" },
            ],
          },
          {
            id: "project-import",
            title: "Импорт и экспорт",
            blocks: [
              { html: "<p>Импорт — обычный выбор файла. Версия проверяется до замены открытой схемы. Импорт не запускает сценарий и не подменяет уже идущий прогон редактора: это другой экран. Экспорт отдаёт файл определения. Ошибка версии или разбора остаётся текстом на странице.</p>" },
            ],
          },
          {
            id: "project-limits",
            title: "Что не общее",
            blocks: [
              { html: "<p>Редактор, отладчик, контур, сети и сценарий не показывают одну живую симуляцию.</p>" },
            ],
          },
        ],
      },
      {
        slug: "examples",
        title: "Примеры",
        lead: "Готовые схемы четырёх устройств и сценарий Arrival. Строка примера открывает отладчик или страницу события.",
        related: [{ target: "debugger", label: "Отладчик" }, { target: "event", label: "Событие" }],
        seeAlso: [{ href: "../examples/index.html", label: "Страница примеров" }],
        sections: [
          {
            id: "examples-open",
            title: "Открыть пример",
            blocks: [
              { html: "<p>На <a href=\"../examples/index.html\">странице примеров</a> таблица называет устройства и ожидаемые границы. Переход ведёт в отладчик с выбранной схемой либо к сценарию Arrival. Ожидание в таблице — проектная модель, не отчёт о запуске игры.</p>" },
            ],
          },
          {
            id: "examples-separate",
            title: "Отдельный экран",
            blocks: [
              { html: "<p>Пример в отладчике не заменяет текст вашего редактора. Возврат в редактор показывает прежний черновик вкладки. Макеты в статьях показывают кнопки и не запускают схему.</p>" },
            ],
          },
        ],
      },
      {
        slug: "network-screen",
        title: "Экран сетей",
        lead: "Отдельная страница создаёт, переименовывает и удаляет сети. Она не прогоняет текст комбинаторов редактора.",
        related: [{ target: "networks-create", label: "Имена сетей" }],
        seeAlso: [{ href: "../networks/index.html", label: "Страница сетей" }, { target: "editor", label: "Редактор" }],
        sections: [
          {
            id: "network-screen-use",
            title: "Что на странице",
            blocks: [
              { html: "<p><a href=\"../networks/index.html\">Сети</a> подключают постоянный источник и читатель по именам портов. Страница не создаёт сеть отдельным объявлением и не исполняет арифметический или сравнивающий текст редактора. Чтобы увидеть шаги комбинаторов, оставайтесь в <a href=\"../../index.html\">редакторе</a> или откройте <a href=\"../debugger/index.html\">отладчик</a>.</p>" },
            ],
          },
        ],
      },
      {
        slug: "debugger",
        title: "Отладчик",
        lead: "Прогон готовой схемы: выбор схемы и сети, шаг, шаг назад, сброс и таблица сигналов.",
        related: [{ target: "simulation-controls", label: "Те же действия шага" }, { target: "examples", label: "Откуда берутся схемы" }],
        seeAlso: [{ href: "../debugger/index.html", label: "Отладчик" }],
        sections: [
          {
            id: "debugger-controls",
            title: "Управление",
            blocks: [
              { html: "<p>На <a href=\"../debugger/index.html\">отладчике</a> выберите схему и сеть. «Запустить» и «Приостановить» ведут прогон, «Шаг» делает одну границу, «Сброс» возвращает её на 0. Скорость задаёт только паузу между шагами. «Шаг назад» восстанавливает сохранённую границу. Номер тика и сигналы — опубликованная граница проектной модели, не запуск Factorio. История хранит ограниченное число границ.</p>" },
            ],
          },
          {
            id: "debugger-view",
            title: "Что видно",
            blocks: [
              { html: "<p>Таблица — сигналы выбранной сети. У схемы «Порог» на границе 0 во входной сети signal-A = 5, выход пуст; после шага на выходе signal-B = 1. Схема «Ошибка расчёта» на делении на ноль не публикует новую границу. Неподдержанный режим не создаёт прогон и не называется совместимостью с игрой.</p>" },
            ],
          },
        ],
      },
      {
        slug: "circuit",
        title: "Контур",
        lead: "Короткий стенд постоянного и арифметического комбинаторов: шаг и сброс без редактора текста.",
        related: [{ target: "arithmetic", label: "Арифметический" }, { target: "constant", label: "Постоянный" }],
        seeAlso: [{ href: "../circuit/index.html", label: "Страница контура" }, { target: "editor", label: "Полный редактор" }],
        sections: [
          {
            id: "circuit-use",
            title: "Когда открывать",
            blocks: [
              { html: "<p><a href=\"../circuit/index.html\">Контур</a> — минимальный срез: постоянный источник и арифметика на общих сетях. Тики на странице проверяют проектную модель, а не запуск Factorio. Свой текст схемы сюда не подставляется. Для своего листинга используйте редактор. Прогон контура не продолжается на других страницах.</p>" },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Решение проблем",
    articles: [
      {
        slug: "problems",
        title: "Решение проблем",
        lead: "Как найти причину ошибки в схеме и исправить её.",
        related: [{ target: "editor-errors", label: "«К месту»" }],
        seeAlso: [{ target: "compatibility", label: "Совместимость" }],
        sections: [
          {
            id: "problems-launch",
            title: "Симуляция не запускается",
            blocks: [
              { html: "<p>Кнопка «Запустить» не публикует границу, если проверка кода нашла ошибку. Откройте строку под кодом, как в <a href=\"#editor-errors\" data-doc-target=\"editor-errors\">ошибках редактора</a>, прочитайте список и при необходимости нажмите «К месту». Частые причины: синтаксис, неизвестный путь и неполный выход сравнивающего. Исправьте текст. Старый снимок, если он был, остаётся помеченным и не считается текущим прогоном.</p>" },
            ],
          },
          {
            id: "problems-unknown",
            title: "Неизвестное имя или сигнал",
            blocks: [
              { html: "<p><code>SSignal.Signals.signal_A</code> — опечатка. Нужен путь из каталога, например <code>Signal.Signals.signal_A</code>. Сеть вне вида <code>red_*</code> / <code>green_*</code> и сигнал не того профиля тоже отклоняются. Подсказка после точки показывает допустимый хвост пути.</p>" },
              sample("unknownPath", "Ошибка · неизвестный путь", "SSignal не является сигналом"),
              { html: "<p class=\"fl-docs__caption\">Фрагмент неверный. Диагностика — <code>unknown-path</code>. Замените <code>SSignal</code> на <code>Signal</code>.</p>" },
            ],
          },
          {
            id: "problems-decider",
            title: "Неполный выход сравнивающего",
            blocks: [
              { html: "<p>Объект только с <code>signal</code> не является ни фиксированным количеством, ни копией. Добавьте <code>constant</code> или оба флага <code>red</code> и <code>green</code>. Не смешивайте <code>constant</code> и флаги у обычного сигнала. Рабочие формы — в <a href=\"#decider-fixed\" data-doc-target=\"decider-fixed\">фиксированном выходе</a> и <a href=\"#decider-copy\" data-doc-target=\"decider-copy\">копировании</a>.</p>" },
              sample("brokenOutput", "Ошибка · { signal }", "Неполный when_true"),
            ],
          },
          {
            id: "problems-empty",
            title: "Нет выходного сигнала",
            blocks: [
              { html: "<p>Выход вычислителя виден только после шага. На границе 0 пустая выходная сеть — норма для сравнивающего и арифметического. Дальше проверьте ветку: если условие ложно и заполнена лишь <code>when_true</code>, сигнала не будет. В примере A = 12 не больше 100, signal-B не появляется.</p>" },
              sample("deciderSilent", "Конфигурация · ложное условие", "when_true не срабатывает"),
              { result: "После шага в red_2 сигнала B нет, во входе signal-A = 12." },
              { html: "<p>Копирование отсутствующего сигнала тоже оставляет выход пустым. Условие по A истинно, но копируется B, которого на красном входе нет.</p>" },
              sample("deciderCopyMissing", "Конфигурация · копия отсутствующего сигнала", "when_true копирует signal-B"),
              { result: "После шага в red_2 нет ни signal-B, ни signal-A." },
            ],
          },
          {
            id: "problems-feedback",
            title: "Количество растёт",
            blocks: [
              { html: "<p>Рост на каждом шаге значит, что выход вернулся во вход. Разведите сети, если нужна разовая передача, или оставьте петлю, если нужен счётчик. Разбор и числа — в <a href=\"#simulation-feedback\" data-doc-target=\"simulation-feedback\">обратной связи</a>: после трёх шагов signal-A = 3.</p>" },
            ],
          },
        ],
      },
    ],
  },
];

export function docArticles() {
  return DOC_GROUPS.flatMap((group) => group.articles.map((article) => ({ ...article, group: group.title })));
}
