# Проверка 0001 · редактор событий на всю ширину

Дата: 2026-12-12.

## Причина

`layoutEvents()` включал `data-event-layout="split"` при ширине `#events-view` ≥ 720 px, хотя боковая колонка `.fl-event-side` в редакторе схемы удалена. CSS резервировал вторую колонку 240 px — пустая полоса справа (в т.ч. при 831 × 982).

## Исправление

- `pages/event/workbench.js`: split только при наличии `.fl-event-side`.
- `ui/styles/layout.css`: двухколоночная сетка только у `.fl-event-work[data-event-layout="split"]:has(.fl-event-side)`.

## Команды и результат

```text
./dev/f-logic test
```

Выход 0 (677 тестов).

```text
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/event-workbench.test.mjs
```

Выход 0, 6 тестов (2026-12-12).

- «поле сценария занимает ширину области при 831 px без пустой колонки справа» — без пустой колонки при отсутствии `.fl-event-side`.
- «при .fl-event-side split от 720 px, ниже — stack и скрытая колонка» — при вставленной `.fl-event-side` в `[data-event-work]`: при ширине 899 px `data-event-layout="split"`, колонка 240 px и `display: flex`; при 719 px — `stack`, боковая колонка скрыта (`display: none`, ширина 0).
- Остальные сценарии файла — без падений.