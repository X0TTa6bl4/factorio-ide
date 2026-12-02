/** Реестр пользовательского руководства. Меню и оглавление строятся из этих данных. */

import { EVENT_SOURCE } from "../event/defaults.js";
import { STATION_SOURCE, TRAIN_SOURCE, STORAGE_SOURCE } from "./event-entities.js";
import { TWO_STATION_SCHEME, TWO_STATION_SOURCE } from "../../src/scenario-examples.js";
import { CATALOG_VERSION, EVENT_DEMO, RELEASE_NOTE, VERSION_CHECKED_ON } from "../release.js";

export const DOC_HOME = "start";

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
      { tick: 0, network: "red_bus", signal: "signal-A", absent: true },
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
  storageLamp: {
    text: `storage chest = new Storage({
  enabled: true,
  mode: "read",
  red_output: red_bus,
  contents: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})

lamp bulb = new Lamp({
  red_input: red_bus,
  use_colors: false,
  condition: {
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_A },
    operation: Lamp.Operation.GT,
    right_operand: { constant: 0 }
  }
})`,
    steps: 1,
    expect: [
      { tick: 0, network: "red_bus", signal: "signal-A", value: 4 },
      { tick: 1, network: "red_bus", signal: "signal-A", value: 4 },
    ],
  },
  stationPresence: {
    text: `train loco = new Train({
  route: [stop],
  transit: 1,
  at: 0
})

station stop = new Station({
  depart: Signal.Signals.signal_D,
  red_output: red_stop
})`,
    steps: 0,
    expect: [
      { tick: 0, network: "red_stop", signal: "signal-T", value: 1 },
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
    text: TWO_STATION_SCHEME,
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
              { html: "<p>Рабочий экран — редактор обычных комбинаторов. В тексте задаются сети, постоянный, арифметический, сравнивающий и выбирающий комбинаторы, а также лампа, хранилище, станция и поезд в поддержанном виде. Отдельная страница ведёт событийный сценарий: это инструмент проверки, его нет в Factorio.</p>" },
              { html: "<p>Симуляция считает проектную модель. Каталог сигналов сверен со снимком Factorio, но игровой прогон этих схем не выполнялся.</p>" },
            ],
          },
          {
            id: "start-open",
            title: "Куда переходить",
            blocks: [
              { html: "<p>Редактор открывается с корня сайта и по адресу конфигурации. Оба адреса одного размещения — один и тот же черновик. Кнопка «Меню» на рабочих страницах открывает «Документация», «Настройки», «Скачать копию», «Загрузить копию» и «Очистить проект». В руководстве та же кнопка открывает «В редактор» и «Настройки»: первый пункт возвращает к черновику и не подставляет другой текст. Пунктов «Документация» и «Очистить проект» в меню руководства нет. Панель выезжает сбоку, а кнопка остаётся на своём месте. На телефоне у экрана с пультом отдельной строки со знаком нет: та же кнопка стоит в пульте. В руководстве и на экранах без пульта она остаётся в шапке. Закрыть можно повторным нажатием, крестиком, касанием мимо панели и Escape. Само открытие меню текст схемы не меняет.</p>" },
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
              { html: "<p>Откройте <a href=\"../../index.html\">редактор</a>. В поле кода замените текст примером ниже. «Очистить проект» в меню шапки возвращает исходный пример и спрашивает подтверждение, если черновик уже изменён. Для этого прохода вставьте листинг сами.</p>" },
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
              { html: "<p>«Сброс» возвращает открытый прогон на границу 0. Текст в поле не меняется. Снова видно signal-A = 12 только во входной сети. «Шаг назад» откатывает снимок прогона и тоже не трогает код.</p>" },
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
              { html: "<p>Текст — конфигурация устройств, а не произвольный исполняемый сценарий. Свободный JavaScript остаётся на <a href=\"../event/index.html\">странице события</a>. Написанный текст, в том числе пустой и с ошибкой, сохраняется в этом браузере для адреса сайта через короткое время после ввода и возвращается после перезагрузки, закрытия вкладки и нового открытия того же браузера. Уход со страницы тоже записывает ожидающий текст. Если браузер не открывает хранилище, страница всё равно открывается: текст остаётся на экране, причина показана, «Скачать копию» отдаёт файл, а уход с несохранённым текстом спрашивает подтверждение. Запись не синхронизируется с GitHub и не переносится на другое устройство. Очистка данных сайта в браузере удаляет её. «Скачать копию» сохраняет файл с текстом схемы, кодом и настройками сценария; «Загрузить копию» возвращает этот файл и не запускает код.</p>" },
              { html: "<p>Примеры в этом руководстве показывают тот же текст теми же цветами, что поле схемы или сценария. Блок нельзя править и запускать: «Копировать» берёт исходные символы. Длинная строка прокручивается внутри блока, пока в «Настройках» не включён перенос. Короткие имена в предложениях остаются без разбора.</p>" },
              { html: "<p>На телефоне шапка с «Код», «Сети», «События», форматированием и историей остаётся на виду, пока открыта экранная клавиатура. Длинный текст прокручивается в поле. Каретка и подсказки остаются над клавиатурой. Поворот экрана и закрытие клавиатуры возвращают обычную высоту и не сбрасывают фокус или историю.</p>" },
              { html: "<p>«Настройки» в меню шапки задают размер кода, показ длинных строк и переносы объектов по типу. Размер общий для поля схемы, сценария и примеров здесь. Перенос только раскладывает длинную строку на экране: сам текст, номера строк и форматирование не меняются. Переносы по типу — отдельно: «В одну строку», «По полю на строку» или «Свои переносы» с выбором полей, перед которыми начинается новая строка. Один выбор действует на все объекты этого типа. У <code>OperandConst</code> нет имени в тексте: <code>{ constant: 20 }</code> в <code>left_operand</code> и такой же объект в <code>right_operand</code> переносятся одинаково. Смена настройки сама текст не переписывает — это делает «Форматировать код». Ширина телефона профиль не выбирает. «По умолчанию» возвращает размер и показ строк. «Обычные переносы» возвращает прежние переносы типов. Код, схемы и история правок при этом не очищаются. Настройки запоминаются в браузере отдельно от черновика.</p>" },
              { html: "<p>«Очистить проект» стоит в меню шапки, отдельно от пульта «Запустить / Шаг / Сброс». Если схема или сценарий отличаются от исходных, пункт описывает потерю правок и спрашивает подтверждение. Отмена оставляет текст, настройки, историю и текущий прогон. Согласие подставляет пример схемы, возвращает сценарий и его настройки, останавливает прогон и забывает прежний черновик этого адреса. После нового открытия старый код не возвращается. Сохранённые схемы не удаляются. На других рабочих страницах тот же пункт меняет только этот черновик и не уходит с экрана. В руководстве пункта очистки нет.</p>" },
            ],
          },
          {
            id: "editor-hints",
            title: "Подсказки",
            blocks: [
              { html: "<p>Меню у каретки открывается при наборе префикса, после точки, в пустом слоте следующего поля и по Ctrl+Space. Слот открывается одинаково после Enter, пробела, запятой и выбора подсказки. Пробел в строке, комментарии или уже записанном значении список не вызывает. Стрелки, Home и End двигают выбор. Enter и клик подставляют пункт. Тот же Enter, который только что открыл список, пункт не выбирает. Tab пункт не принимает. Escape закрывает список и не открывает его снова от прокрутки.</p>" },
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
            ],
          },
          {
            id: "editor-keys",
            title: "Tab, Enter и Escape",
            blocks: [
              { html: "<p>Tab — отступ. Enter — выбрать подсказку, если меню открыто. Escape в меню подсказок только закрывает список. Escape над всплывающей подсказкой кнопки скрывает эту подсказку и не меняет документ.</p>" },
              { html: "<p>В поле схемы <code>(</code>, <code>[</code> и <code>{</code> дописывают пару, если такой закрывающей ещё нет сразу следом. Курсор остаётся между скобками. Строка, комментарий, незавершённый ввод с экранной клавиатуры и вставка готового фрагмента пару не добавляют. Повторный ввод поставленной закрывающей переходит через неё. Backspace между пустой такой парой удаляет обе скобки. Enter после законченного значения ставит запятую и отступ; внутри незавершённого значения, строки и комментария запятую не ставит. Enter внутри объекта массива продолжает его поля, а Enter после закрытого элемента добавляет следующий <code>{}</code>. Сценарий на представлении «События» этих заготовок не получает.</p>" },
            ],
          },
          {
            id: "editor-format",
            title: "Форматирование",
            blocks: [
              { html: "<p>Форматирование — кнопка «Форматировать код» и сочетания ⌥⌘L на macOS, Ctrl+Alt+L на Windows и Linux. Сочетание действует только пока фокус в поле кода схемы. На представлении «События» кнопка выключена: этот форматтер не меняет JavaScript сценария. Кнопка и сочетание вызывают одно действие. Поля известного типа встают в порядок каталога, комментарий остаётся при своём поле. Пока для типа не выбран свой режим, короткий вложенный объект до 80 символов остаётся в одну строку, более длинный раскрывается по полям. Выбранный в «Настройках» режим применяется ко всем таким объектам, в том числе без имени. Ширина телефона сама текст не переписывает и режим не выбирает. Визуальный перенос включается в «Настройках» и не меняет текст. Комментарий <code>//</code> не даёт остатку строки слиться с ним. Завершающая запятая без продолжения снимается, запятая между элементами остаётся. Пустой <code>{}</code> в массиве объектов конфигурации убирается; объект с комментарием и <code>state: {}</code> остаются. Незаконченный фрагмент не выбрасывается: точная соседняя декларация форматируется, хвост сохраняется. Повторный вызов не меняет уже отформатированный текст. Правка — один шаг отмены, каретка остаётся у того же места.</p>" },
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
              { html: "<p>В одной сети вклады с одним и тем же сигналом складываются. Два постоянных источника signal-A = 3 и signal-A = 7 дают <strong>signal-A = 10</strong> уже на границе 0. Нулевая сумма канал не хранит: 3 и −3 оставляют сеть без сигнала A, чтение этого канала даёт 0.</p>" },
              sample("networkSum", "Конфигурация · сумма в одной сети", "Два источника signal-A"),
              { result: "Граница 0: red_bus signal-A = 10." },
              sample("networkCancel", "Конфигурация · взаимное гашение", "signal-A = 3 и signal-A = −3"),
              { result: "Граница 0: канала signal-A нет." },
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
              { html: "<p>Поле <code>run</code> событийного блока. Порядок: <code>every_tick</code>, <code>input_changed</code>. Если объект записан, оба boolean обязательны. Если поля <code>run</code> нет, подставляется <code>{ every_tick: true, input_changed: false }</code>. Два <code>false</code> допустимы.</p>" },
            ],
          },
          {
            id: "types-event-output",
            title: "EventOutput",
            blocks: [
              { html: "<p>Аргумент <code>setOutput</code> и <code>pulse</code>, не поле в тексте схемы. Порядок: <code>red</code>, <code>green</code>, <code>signals</code>. Флаги — boolean и обязательны. <code>signals</code> — массив <code>SignalCount</code>. Оба флага <code>false</code> допустимы и не пишут вклад.</p>" },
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
              { html: "<p>В редакторе «Запустить» публикует границу 0 и повторяет шаг, пока вы не нажмёте «Приостановить». Скорость — 1, 2, 4 или 10 тиков в секунду и задаёт только паузу между шагами. «Шаг» без прогона открывает границу 0, при открытом прогоне делает один шаг. «Сброс» возвращает прогон на границу 0. «Шаг назад» восстанавливает предыдущий снимок и не меняет текст.</p>" },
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
    title: "Устройства и события",
    articles: [
      {
        slug: "lamp",
        title: "Лампа",
        lead: "Смотрит на входы и не пишет сигналы. Рядом с хранилищем она не меняет количество в сети.",
        related: [{ target: "operands-signal", label: "Сигнальный операнд" }, { target: "storage", label: "Хранилище" }],
        seeAlso: [{ target: "networks-reading", label: "Чтение сети" }],
        sections: [
          {
            id: "lamp-condition",
            title: "Условие",
            blocks: [
              { html: "<p>Запись — <code>lamp имя = new Lamp({ ... })</code>. Обязательны одно <code>condition</code> типа <a href=\"#types-lamp-condition\" data-doc-target=\"types-lamp-condition\"><code>LampCondition</code></a> и логическое <code>use_colors</code>. Условие содержит левый операнд, операцию <code>Lamp.Operation</code> и правый операнд. Выходных портов нет. При <code>use_colors: false</code> поле <code>color_mode</code> указывать нельзя. При <code>use_colors: true</code> нужен режим <code>mapping</code>, <code>components</code> или <code>packed</code>; сам режим по умолчанию не подставляется.</p>" },
              sample("storageLamp", "Конфигурация · лампа и хранилище", "Лампа читает red_bus и не добавляет сигнал"),
              { result: "Граница 0 и следующий шаг: red_bus signal-A = 4. Это вклад хранилища. Лампа отдельного сигнала не публикует." },
            ],
          },
          {
            id: "lamp-limits",
            title: "Ограничения",
            blocks: [
              { html: "<p>Несколько условий, метасигналы и логистическое условие в эту форму не входят. Неизвестные поля игрового поведения лампы отклоняются. Цвет наблюдается только при истинном условии и включённых цветах. Игровой прогон лампы не выполнялся.</p>" },
            ],
          },
        ],
      },
      {
        slug: "storage",
        title: "Хранилище",
        lead: "Источник заранее заданного содержимого. Вклад есть на границе 0 и повторяется, пока описание прогона не пересобрано.",
        related: [{ target: "constant", label: "Постоянный источник" }, { target: "signals-counts", label: "Пары количеств" }],
        seeAlso: [{ target: "lamp", label: "Лампа" }],
        sections: [
          {
            id: "storage-example",
            title: "Чтение списка",
            blocks: [
              { html: "<p>Запись — <code>storage имя = new Storage({ ... })</code>. Обязательны <code>enabled</code>, <code>mode: \"read\"</code> и <code>contents</code> — массив <a href=\"#types-signal-count\" data-doc-target=\"types-signal-count\"><code>SignalCount</code></a>. Входы запрещены. <code>enabled: false</code> публикует пустой вклад, список при этом остаётся в описании.</p>" },
              { html: "<p>В общем примере с лампой хранилище пишет signal-A = 4 в <code>red_bus</code> уже на границе 0. Шаг это число не увеличивает.</p>" },
              sample("storageLamp", "Конфигурация · хранилище", "mode read, signal-A = 4"),
              { result: "Граница 0: red_bus signal-A = 4. После шага количество то же." },
            ],
          },
          {
            id: "storage-limits",
            title: "Ограничения",
            blocks: [
              { error: { title: "Другие режимы", html: "<code>empty-slots</code>, <code>requests</code>, <code>enable</code>, <code>pipeline</code> и <code>temperature</code> отклоняются до прогона. Число в <code>contents</code> — количество сигнала, а не число занятых ячеек." } },
            ],
          },
        ],
      },
      {
        slug: "trains",
        title: "Станции и поезда",
        lead: "Упрощённое присутствие поезда на станции. Это не маршрут Factorio и не физика состава.",
        related: [{ target: "simulation-ticks", label: "Граница 0" }, { target: "compatibility", label: "Граница модели" }],
        seeAlso: [{ target: "networks-ports", label: "Выход в сеть" }],
        sections: [
          {
            id: "trains-example",
            title: "Присутствие",
            blocks: [
              { html: "<p>Станция публикует виртуальный signal-T = 1, когда поезд стоит на ней. Сигнал отправления <code>depart</code> обязателен: поезд готовится уехать, когда сумма этого сигнала на входах больше 0. У поезда нет портов. Маршрут — имена станций, <code>transit</code> — целое число границ не меньше 1, <code>at</code> — индекс начальной станции.</p>" },
              sample("stationPresence", "Конфигурация · станция и поезд", "Поезд стоит на stop, в сети signal-T"),
              { result: "Граница 0: red_stop signal-T = 1. Поезд уже на станции, отдельного события прибытия на этой границе нет." },
            ],
          },
          {
            id: "trains-limits",
            title: "Ограничения",
            blocks: [
              { html: "<p>Чтение содержимого состава, лимит поездов, приоритет и включение остановки по условию не считаются. Два поезда с одной начальной станцией не создают прогон. Если два поезда оказались бы на одной станции в одном шаге, новая граница не публикуется и победитель не выбирается. <code>transit: 0</code> запрещён.</p>" },
            ],
          },
        ],
      },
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
              { html: "<p>В редакторе «Код», «Сети» и «События» меняют содержимое той же страницы: текст схемы, таблицу сигналов и сценарий. Адрес не меняется. Пуск, пауза, шаг, сброс и номер тика общие для схемы и сценария. Таблица показывает один опубликованный снимок; подпись называет открытое представление. Прямая страница <a href=\"../event/index.html\">сценария</a> остаётся отдельным стендом и этот прогон не ведёт. Текст сценария — JavaScript класса, который расширяет EventCombinator. Запуск отправляет модуль в Worker и не исполняет его в поле страницы. Поле <code>run</code> в конфигурации блока — <a href=\"#types-event-run\" data-doc-target=\"types-event-run\"><code>EventRun</code></a>. Выход из сценария — <a href=\"#types-event-output\" data-doc-target=\"types-event-output\"><code>EventOutput</code></a>, очистка — <a href=\"#types-event-clear\" data-doc-target=\"types-event-clear\"><code>EventClear</code></a>, сообщение — <a href=\"#types-event-message\" data-doc-target=\"types-event-message\"><code>EventMessage</code></a>.</p>" },
              { html: "<p>«Настройки и подключения» и «Состояние, сообщения и снимок» раскрываются и держат «Выполнять каждый тик», «Выполнять при изменении входов», начальное состояние JSON и лимит исполнителя в миллисекундах. Лимит — сколько хост ждёт ответ Worker. Это не длительность виртуального тика. Вход и выход одного цвета на стенде смотрят в одну сеть: следующий шаг читает уже опубликованный выход. Скрытые настройки сохраняют введённые значения.</p>" },
            ],
          },
          {
            id: "event-example",
            title: "Запуск Arrival",
            blocks: [
              { html: `<p>Встроенный сценарий Arrival описан на странице так: ${EVENT_DEMO.expect} Нажмите «Проверить», дождитесь готовности, затем «Шаг». На границе 0 красная сеть пуста. На границе 1 в ней виден signal-A, а в состоянии блока <code>arrived</code> становится true.</p>` },
              {
                language: "javascript",
                text: EVENT_SOURCE,
                caption: "JavaScript · Arrival",
                label: "Сценарий Arrival, только для чтения",
              },
              { result: "Граница 0: красная сеть без сигналов. После одного шага signal-A = 1 и arrived = true." },
              { html: "<p>Короткая причина появляется у кода. Полный текст — по кнопке «Подробнее». «Снимок границы» в разделе состояния запоминает опубликованную границу и восстанавливает её без нового init. «Сброс» возвращает начальную границу. «Остановить» прерывает Worker и не является паузой редактора.</p>" },
            ],
          },
          {
            id: "event-boundary",
            title: "Граница чтения и граница выдачи",
            blocks: [
              { html: "<p><code>this.tick</code> — уже опубликованная граница, которую сценарий читает. <code>this.nextTick</code> — граница, в которую попадут <code>setOutput</code>, <code>pulse</code> и <code>clearOutput</code>. Чтобы сигнал был виден на границе 15, действие выполняется на шаге 14→15: в коде проверяется <code>nextTick === 15</code>. На границе 14 этого сигнала ещё нет.</p>" },
              { html: "<p>Обычный комбинатор читает ту же опубликованную границу и пишет свою следующую. Если сценарий выдал signal-C на границе 1, сравнивающий увидит его при чтении этой границы и покажет свой выход на границе 2.</p>" },
            ],
          },
          {
            id: "event-pulse-hold",
            title: "Импульс и удержание",
            blocks: [
              { html: "<p><code>pulse</code> с длительностью 1 участвует только в границе выдачи. На следующей границе этот вклад уже снят, даже если <code>main</code> больше не вызывается. <code>setOutput</code> заменяет удерживаемую таблицу выбранной сети и оставляет её, пока сценарий не запишет другую или не очистит выход. Удержание не обрывает уже выданный импульс; очистка обрывает.</p>" },
              { html: "<p>«Сброс» возвращает общий прогон на границу 0 и снова вызывает <code>init</code>. Импульсы и удержание прошлого прогона не переносятся. Пока вход, по которому пойман фронт, остаётся ненулевым, условие «было 0, стало не 0» не назначает второй импульс.</p>" },
            ],
          },
          {
            id: "event-two-stations",
            title: "Две станции",
            blocks: [
              { html: "<p>Пример проверяет выбор одной из двух электрически независимых станций и три шаблона расписания. Готовность — signal-A на <code>green_ready_a</code> или <code>green_ready_b</code>. Сценарий <code>dispatcher</code> читает обе и удерживает signal-C только на проводе выбранной станции, <code>red_pick_a</code> или <code>red_pick_b</code>. Сравнивающий этой станции пишет signal-B на <code>green_seen_a</code> или <code>green_seen_b</code> следующей границей. Вторая станция не получает ни signal-C, ни реакцию. Общих проводов у станций нет: сценарий связывает их только своим состоянием.</p>" },
              { html: "<p>Три шаблона в кнопке «Пример» на экране «События» и в классе ниже. Импульс signal-A = 1 в <code>green_2</code> виден на границе 15 и снят на 16. signal-C уже есть в <code>green_1</code> на границе 0, поэтому импульс signal-B = 1 в <code>red_4</code> выходит на границе 1 и снят на 2. Счётчик в <code>green_clock</code> доходит до 19 на границе 19; сравнивающий публикует signal-T = 1 в <code>green_5</code> на границе 20 и держит его дальше. Через пять тиков после этой границы чтения сценарий выдаёт импульс signal-C = 1 в <code>red_7</code>: на 24 его нет, на 25 он есть, на 26 снят. T на 24, 25 и 26 остаётся 1, второго импульса нет.</p>" },
              { html: "<p>Как повторить. Откройте <a href=\"../../index.html\">редактор</a>. На экране «Код» замените текст листингом схемы. На экране «События» выберите <code>dispatcher</code>. В «Подключениях» отметьте входы <code>green_1</code>, <code>green_5</code>, <code>green_ready_a</code>, <code>green_ready_b</code> и выходы <code>green_2</code>, <code>red_4</code>, <code>red_7</code>, <code>red_pick_a</code>, <code>red_pick_b</code>. Вставьте класс в код. «Шаг» общей панели публикует границу 0 и дальше продвигает один прогон. Таблица на «Коде» и сигналы на «Событиях» читают этот снимок. При первой готовности выбрана станция A. «Сброс» возвращает границу 0 без импульсов и без signal-C. Перенесите signal-A = 1 с <code>green_ready_a</code> на <code>green_ready_b</code>, снова нажмите «Шаг»: выбрана станция B, станция A молчит.</p>" },
              sample("twoStations", "Конфигурация · две станции", "Готовность A, счётчик до signal-T и наблюдатели выбора"),
              { language: "javascript", text: TWO_STATION_SOURCE, caption: "JavaScript · выбор станции", label: "Сценарий двух станций, только для чтения" },
              { result: "Граница 1: signal-C только в red_pick_a. Граница 2: signal-B в green_seen_a, green_seen_b пуст. Границы 14/15/16: signal-A в green_2 отсутствует, равен 1, снят. Границы 24/25/26: signal-C в red_7 отсутствует, равен 1, снят; signal-T в green_5 остаётся 1." },
            ],
          },
          {
            id: "event-limits",
            title: "Ограничения",
            blocks: [
              { html: "<p>Событийный блок не заменяет четыре игровых комбинатора и не моделирует поезд: присутствие в этом примере задано сигналом T из схемы. Прямая страница сценария не делит прогон с редактором. Имя сети в сценарии работает только для провода, отмеченного в подключениях этого блока.</p>" },
            ],
          },
        ],
      },
    ],
  },
  {
    title: "Готовые событийные сущности",
    articles: [{
      slug: "event-entities",
      title: "Станция, поезд и хранилище",
      lead: "Самостоятельные заготовки событийных сценариев: они имитируют выбранные ситуации и рассчитаны на дальнейшую доработку.",
      related: [{ target: "event", label: "Событийный комбинатор" }],
      sections: [
        {
          id: "event-entities-start",
          title: "Как запустить",
          blocks: [
            { html: "<p>Скопируйте один из классов в <a href=\"../event/index.html\">редактор сценария</a>, включите «Выполнять каждый тик», нажмите «Проверить», затем делайте шаги. Каждый пример самостоятельный: текущий стенд принимает один класс и не связывает эти три сценария между собой. Обычные комбинаторы не нужны. Красный выход подключён к красной сети стенда, зелёный не используется; входы эти примеры не читают.</p>" },
            { html: "<p>Ориентир — Factorio 2.1.25: <a href=\"https://wiki.factorio.com/Train_stop\">станция</a> может передавать данные остановившегося поезда, а <a href=\"https://wiki.factorio.com/Circuit_network\">хранилище</a> — своё содержимое. Ниже не игровая реализация и не проверка полного соответствия: время прибытия, отправления и изменения груза заданы в коде.</p>" },
          ],
        },
        {
          id: "event-entity-station",
          title: "Станция: присутствие поезда",
          blocks: [
            { html: "<p>Входов нет. На красном выходе <code>signal-T = 1</code> означает присутствие условного поезда. Прибытие задано на границе 3, отправление — на границе 7. Это условный индикатор, а не игровой идентификатор поезда. Измените числа в коде, чтобы задать другую ситуацию.</p>" },
            { language: "javascript", text: STATION_SOURCE, caption: "JavaScript · станция", label: "Сценарий станции, только для чтения" },
            { result: "Границы 0–2: signal-T отсутствует; 3–6: signal-T = 1; с 7: отсутствует." },
          ],
        },
        {
          id: "event-entity-train",
          title: "Поезд: остановка и движение",
          blocks: [
            { html: "<p>Входов нет. Условный поезд стоит три тика, затем четыре тика находится в пути и повторяет цикл. Красный выход <code>signal-T = 1</code> показывает остановку; состояние <code>position</code> видно в стенде. Маршруты, топливо, груз и правила ожидания не моделируются.</p>" },
            { language: "javascript", text: TRAIN_SOURCE, caption: "JavaScript · поезд", label: "Сценарий поезда, только для чтения" },
            { result: "Границы 0–2: остановка; 3–6: движение; 7–9: остановка; с 10: движение." },
          ],
        },
        {
          id: "event-entity-storage",
          title: "Хранилище: содержимое",
          blocks: [
            { html: "<p>Входов нет. Красный выход показывает количество железных плит из <code>state.amount</code>. На границе 3 условная поставка добавляет 40, на границе 6 расход убирает 60. Вместимость, реальные перемещения предметов и свободные ячейки не моделируются.</p>" },
            { language: "javascript", text: STORAGE_SOURCE, caption: "JavaScript · хранилище", label: "Сценарий хранилища, только для чтения" },
            { result: "Границы 0–2: 100 плит; 3–5: 140; с 6: 80." },
          ],
        },
      ],
    }],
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
