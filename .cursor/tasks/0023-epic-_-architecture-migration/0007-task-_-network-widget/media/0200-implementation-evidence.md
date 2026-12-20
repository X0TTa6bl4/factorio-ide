# 0200 — IMPLEMENTATION: patch/session (UI-02, UI-03, UI-07)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0200-implementation-01.md`).  
**Предшественник:** TESTS PASS (`grok-0200-tests-01.md`, manifest sha `ce7f1ff4…ad2dc`).

## Реализация

| Файл | Изменения |
|---|---|
| `ui/widgets/network-panel/panel.mjs` | `deliver` через `applyPresentationDelivery` (0006); сессия/`confirmedSession` + `initialLayout`; инкрементальный DOM; фокус/scroll; `onLayoutChange` только после `pointerdown` на summary группы; инкрементальный ререндер групп только на trusted `toggle` |
| `ui/widgets/network-panel/sync-dom.mjs` | Синхронизация сетей/сигналов по ключам при patch |
| `ui/widgets/network-panel/render-dom.mjs` | Рендер колонок, disclosure, навигация; `data-network` на блоке |
| `ui/widgets/network-panel/index.mjs` | Делегирование в `mountNetworkPanel` (0100) |

Frozen не менялись: `test/ui-component/network-widget.test.mjs`, fixtures/registry.

## CLI (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/projection-schema.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **28/28 GREEN** (11 UI + 17 contract) |
| Журнал | [network-widget-green-r01.log](./network-widget-green-r01.log) |

## ID → результат

| ID | Статус |
|---|---|
| UI-02.01, UI-02.02 | pass — patch/applied, якоря узлов, scroll, фокус после удаления вклада |
| UI-03.01, UI-03.02 | pass — ignored/needs-snapshot/invalid без мутаций; applied + navigate |
| UI-07.01 | pass — v12 устойчив, CT-05 invalid, 0 мутаций при отказе |
| UI-07.02 | pass — подтверждённая next-session: сброс фильтра/строк, `initialLayout` групп, пустые journals |
| UI-01.*, CT-* | pass — регрессия без изменений frozen-тестов |

## Заметки

- Повтор того же snapshot после patch с тем же JSON → `applied` без лишнего DOM (UI-02.01).
- Дубликат snapshot без предшествующего patch → `ignored` (UI-03.01).
- Программная смена раскрытия групп (смена сессии) не вызывает `onLayoutChange`.

## Манифест — preview (implementation)

После `grok-0200-implementation-01.md` PASS выполнить `save` с тем же набором `--include`, что и для TESTS, плюс продуктовые файлы из таблицы выше.

Коммит по поручению пользователя не выполнялся.