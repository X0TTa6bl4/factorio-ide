# 0300 — IMPLEMENTATION: UI-04 lifecycle (rev.01)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0300-implementation-01.md`).  
**TESTS PASS:** [grok-0300-tests-01.md](./grok-0300-tests-01.md), manifest review 1, sha `f65acd1e15aa9b8531170c2355d646ea0c4559b36ac5215786106f0a4f239dd3`.  
**Коммит:** не выполнялся (по поручению).

## Продуктовые изменения

| Файл | Изменения |
|---|---|
| `ui/widgets/network-panel/panel.mjs` | Префикс DOM id для `network-widget-host-secondary` (`nw-sec-*`); `destroy()` сбрасывает sinks и карты; `sessionLayoutMute` на `confirmedSession`; `onLayoutChange` только на пользовательский клик по summary группы (следующее `open` = `!details.open`, т.к. headless Playwright не шлёт `toggle`); программные `setData`/`patch`/сессия без layout |
| `ui/widgets/network-panel/render-dom.mjs` | Enter/Space на `[data-connection-jump]` и `[data-source-jump]` (клавиатурный NAV-05 в UI-04.01) |

Frozen `test/**`, fixtures и registry **не изменялись**.

## CLI (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **25/25 GREEN** (14 UI + 11 contract) |
| Журнал | [network-widget-green-0300-implementation-r01.log](./network-widget-green-0300-implementation-r01.log) |

## Сверка манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0300-events-lifecycle.md
```

Перед `save` после IMP: `check` → **mismatch** только по product (`panel.mjs`, `render-dom.mjs`); frozen sha `f65acd1e…` без drift — норма для r01 до обновления манифеста на ревью.

## ID → результат

| ID | Статус | Примечание |
|---|---|---|
| UI-04.01 | pass | Уникальные id; dual patch; red Enter / green click → по одному navigate в primary |
| UI-04.02 | pass | destroy + deferred; повторный mount без утечек |
| UI-04.03 | pass | Один layoutChange после клика по группе; setData/patch/confirmed session без layout |
| UI-01 … UI-03, UI-07 | pass | Регрессия 0200 |
| NAV-05, CT-01 … CT-03, контроль TESTS | pass | Contract |

## Заметка по Playwright

В изолированном Chromium клик по `<summary>` меняет `details.open` без события `toggle`. Раскладка испускается из обработчика `click` на summary с предсказанным следующим состоянием; `toggle` по-прежнему синхронизирует модель и инкрементальный ререндер в браузерах, где событие приходит.