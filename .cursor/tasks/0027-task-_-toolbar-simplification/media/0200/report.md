# 0027/0200 — отчёт исполнителя

## Версии context (после правок)

| ID | revision |
|---|---|
| 0027/0200 | `9c90b45afdb6e88d9e6f306837706870da391a5f98f95f3ee71d93f5fa48d801` |
| 0027 | `6b1a82d82ef9e815b36ad73559565d3d50a094d4399d9581a749de8f747d3b15` |

Вход: testsRevision `b4be112b11ceb03132ccafbeed5de09db045d708a11b69b74b51526e904b64f6` (ревью TESTS №05).

## Удалённая / упрощённая логика

`ui/scripts/simulation-toolbar.js`:

- `syncKeyboardDomId` / `syncKeyboardDomIds` и привязка `id` кнопок к `aria-label`.
- Глобальные `document` `focusin` / `pointerdown` и `MutationObserver` на `document.documentElement`.
- Ручной `keydown` Enter/Space на Step.
- Второй async-путь `speed` в `change` и восстановление DOM в `then`/`catch` у `dispatch`.
- Полная перерисовка на каждый `update` (заменена сигнатурой `paintSignature` и сравнением отображаемых значений).
- `lastFocusedInToolbar`, локальный `focusin` и перенос фокуса при внешнем активном элементе (исправлено: `document.activeElement` до `applyAvailability`, внешний фокус не трогаем).

`ui/components/compact-toolbar.html`:

- Фиксированные `id` `compact-speed*` (уникальность — в `widgets.js`).

`ui/scripts/widgets.js`:

- `ensureToolbarSpeedSelectIds` перед `buildSelect` для `data-value-only` в пульте (в т.ч. после раннего `mountWidgets` в каталоге).

## Проверка ID

| check | команда | exit | исход |
|---|---|---:|---|
| toolbar | `node ui/tests/simulation-toolbar.mjs` | 0 | PASS TB-01–14 |
| compact | `node ui/tests/compact.mjs` | 0 | PASS 42 комбинации |
| catalog | `node ui/tests/check.mjs` | 0 | PASS 41 проверок (как 0026) |

Логи прогона 02: [implementation/toolbar-02.log](./implementation/toolbar-02.log), [implementation/compact-02.log](./implementation/compact-02.log), [implementation/catalog-02.log](./implementation/catalog-02.log).  
Предыдущие журналы: [toolbar.log](./implementation/toolbar.log) (exit 1, TB-14/13 до правок).

## Доработка по архитектору (прогон 02)

1. `document.activeElement` фиксируется до `applyAvailability`; при фокусе вне пульта (включая `body` после клика по нефокусируемому тексту) фокус не меняется.
2. `paintSignature` и сравнение текста/атрибутов причины, `tickData`, статической скорости, play — повтор с одним полем `version` не пишет в DOM (TB-14 pending/error version-only).
3. Удалены `focusin` и `lastFocusedInToolbar`.

## Принятые тесты

`ui/tests/simulation-toolbar.mjs` на шаге 0200 **не менялся** (testsRevision `b4be112b…`, ревью №05).

## Критерии 0200 (только по прогону)

- **C1** — подтверждён прогоном (TB-07, TB-12).
- **C2** — подтверждён прогоном (TB-09).
- **C3** — на ревью управляющему (TB-09/10/13; локальные слушатели, без глобальных подписок пульта).
- **C4** — подтверждён прогоном (TB-11, TB-14, compact, catalog); ревью кода — управляющему.