---
type: subtask
status: done
priority: medium
created: 2026-12-06
updated: 2026-12-06
parent: ./0000-event-api-cleanup.md
---

# Убрать лишние настройки, свойства и методы

[Основная задача](0000-event-api-cleanup.md)

## Что сделать и проверить

Начать с `src/event.js`, `src/scenario.js`, `src/runtime.js`, сборки разделов и настроек вкладки «События». Удалить из публичного API события `runMode`, настройки `every_tick` и `input_changed`, `red_input`, `green_input`, `red_output`, `green_output`, `participate`, методы `readSignal()`, `readSignals()`, `setOutput()`, `clearOutput()`, `this.pulse()`, `wakeAt()`, `cancelWake()` и `this.random()`. Удалить связанный код расписания и генератора события, когда у него больше нет потребителей. Сохранить внутреннее различение типов устройств там, где оно нужно движку. Цветовые порты обычных комбинаторов остаются частью их API. Сохранить `init()`, `main()`, `tick`, `nextTick`, API сообщений и текущий адресный доступ к `public`-полям. Для чтения и записи пользоваться `Network.<сеть>.get/read/set/pulse/clear`. Эпик выполняется в бета-тесте; мигратор и режим совместимости не требуются.
