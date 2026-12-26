# 0026/0200 — отчёт исполнителя (попытка 3)

## Ответ на ревью IMPLEMENTATION №02 (TB-FOCUS-OUTSIDE)

**Причина:** клик по нефокусируемому тексту вне пульта оставлял `lastFocusedInToolbar`, при `analysis=pending` срабатыал `root.focus()` при `activeElement=BODY`.

**Исправление:** `pointerdown` на document (capture): цель вне `root` → `lastFocusedInToolbar = null`. `focusin` на внешнюю кнопку по-прежнему очищает учёт; TB-10 pending внутри пульта без внешнего клика не затронут.

**Проверка:** `verify-open-issues.mjs` — `FOCUS_OUTSIDE_TEXT`: Step → click `#outside-text` → `update(pending)` → `activeElement` BODY **ok**; `FOCUS_OUTSIDE_BUTTON` и TB-01–11 — **ok**.

## Ответ на ревью IMPLEMENTATION №01

Исправления по открытым замечаниям в продукте и `ui/README.md`. Принятые тесты не менялись.

| ID | суть | проверка |
|----|------|----------|
| TB-KEY-LEAK | Убран глобальный `window` keydown; Step только при `document.activeElement === step`. `focusin` на document сбрасывает учёт фокуса вне пульта | `verify-open-issues.mjs`: compact textarea + Enter/Space, тик не меняется (`ok`) |
| TB-FOCUS-PLAY | Убран принудительный перевод на Pause при `playing`, если текущая кнопка (скорость) остаётся доступной | harness: фокус на speed + `update(playing)` → фокус на speed (`ok`) |
| TB-FOCUS-OUTSIDE | `focusAfterUpdate` не трогает фокус при `active` вне пульта; pending не забирает внешний фокус | external button + `update(pending)` → `external-focus` (`ok`) |
| TB-SESSION | `sessionId` проверяется regex канонического UUID до `mountWidgets` | невалидный id → `TypeError`, DOM тика не меняется (`ok`) |
| DOC-API | README: корни `[data-compact-toolbar]` и галерея, UUID, команды (клик, Enter/Space на Step, speed) | сверка с `simulation-toolbar.js` |

Скрипт сценариев: [implementation/verify-open-issues.mjs](implementation/verify-open-issues.mjs).

## Docker (`f-logic-ui-check:1.56.1`, один контейнер)

```sh
timeout --verbose --kill-after=10s 300s node ui/tests/simulation-toolbar.mjs   # exit 0, 11/11
timeout --verbose --kill-after=10s 1800s node ui/tests/compact.mjs            # exit 0, 42/42
timeout --verbose --kill-after=10s 1800s node ui/tests/check.mjs              # exit 0, 41/41
```

Журналы: [implementation/](implementation/). Доказательство: [implementation/green.json](implementation/green.json).

## revision / greenSha256

- **0026/0200 revision:** `835cb3399c6efc59bed4ff584919e3a46b0770139680008781f6cf7778119065`
- **greenSha256:** `6c178791ea7c850320ae98d7ed611b61b8629e6616d014c3c0f4616ffc4dbfde`

## Риски

- `lastFocusedInToolbar` для переноса фокуса при `update` из `page.evaluate` (тело документа): не должно конфликтовать с внешним фокусом, если `focusin` зафиксировал элемент вне пульта.
- catalog: как в ревью №01, редкий flake gutter scrollTop; при повторном прогоне exit 0.