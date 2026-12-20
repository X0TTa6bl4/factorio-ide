# Приёмка 0009

## Изменения

- `pages/configure/page.js`: `invalidateSharedRun` без полного `render`; `renderSchemeTypingSurface` / `paintEditorSurface`; разделение `renderPlaybackControls` и `renderRunChrome`; `playback.onChange` без `renderView` при `heldSchemeSerial` или `schemeRunInvalidated`; счётчики `document.__flSchemeInputMetrics`.
- `test/browser/editor-input-ui-updates.test.mjs`: UI-01–UI-04 (пробел/комментарий, гонка со шагом, автопара/IME/undo, сценарий и сброс).

## Проверки

```sh
./dev/f-logic test:full
```

Docker (фрагмент из `dev/f-logic`):

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/editor-input-ui-updates.test.mjs
```

## Результаты (2026-12-18)

- `editor-input-ui-updates.test.mjs`: **7/7**.
- `./dev/f-logic test:full`: см. вывод оркестратора (unit + browser + c8).

## Замер

Парный до/after по [протоколу эпика](../0000-global-sections-and-networks.md#протокол-замеров) — после 0011; ориентир: синхронный `input` без второго `renderView`, счётчики в тестах.