# Приёмка 0011 — fix-up 0001 (round15, Grok #3)

## Снимок

- База timing: `956e151edc49f68f83ecf5fd90e39a3a689101fe`
- HEAD: незакоммиченный (`config-analysis-host.js`, `config-analysis-worker.js`, `incremental-editor-paint.test.mjs`)
- Коммит: **не** выполнялся

## Прогоны

| Команда | Результат | Лог |
| --- | --- | --- |
| PAINT isolated | **19 / 0** | `/tmp/incremental-editor-paint-round15.log` |
| `test:full` | **1160 / 0** (~9 min) | `/tmp/test-full-round15.log` |

## PAINT-01 — фактические счётчики (round15, 1440×900, nowrap)

Порог `budget` = `viewportSpan + 2×EDITOR_LINE_BUFFER(12) + 12`. После вставки `z`: `tokenLines` → **3** (инкремент).

### ~500 строк

| Место | budget | viewport (после) | liveRows | paintLines | token (до→после) | gutterLive | identityReuse |
| --- | ---: | --- | ---: | ---: | --- | ---: | ---: |
| start | 79 | 0–42 | 43 | 43 | 500→3 | 43 | 42 |
| middle | 91 | 230–284 | 55 | 55 | 500→3 | 55 | 54 |
| end | 78 | 458–499 | 42 | 42 | 500→3 | 42 | 41 |

### ~4800 строк (`schemeCombinators(800)`)

| Место | budget | viewport (после) | liveRows | paintLines | token (до→после) | gutterLive | identityReuse |
| --- | ---: | --- | ---: | ---: | --- | ---: | ---: |
| start | 81 | 0–42 | 43 | 43 | 4801→3 | 43 | 42 |
| middle | 93 | 2380–2434 | 55 | 55 | 4801→3 | 55 | 54 |
| end | 80 | 4757–4801 | 45 | 45 | 4801→3 | 44 | 43 |

Сырые строки: [paint01-round15.log](./paint01-round15.log), `/tmp/incremental-editor-paint-round15.log`.

## PAINT-04 — порядок fresh → stale (round15)

Контракт: delay только на **первый** `check-section` (broken); **без** ожидания ошибки; сразу fixed; UI OK; затем delayed broken.

Пример лога (`@@PAINT04@@`):

```json
{"gapMs":17,"fresh":{"revision":3,"diagnostics":0},"stale":{"revision":2,"diagnostics":1},...}
```

Проверки: `fresh.at < stale.at`, `fresh.revision > stale.revision`, после stale — текст/selection/отметки без отката.

Хуки: `__configAnalysisDelayNextCheckMs`, `__configAnalysisTestCheckLog[]` (`at`, `revision`, `diagnostics`).

## PAINT-03 — геометрия

- `assertLogicalLineAligned`: `getBoundingClientRect` gutter № строки vs paint `[data-line]`; для nowrap — оценка ряда textarea.
- 390/1440: wrap, масштаб 18/12 px, undo без ручного `setSelectionRange` (точный **текст**; selection после undo — где сохраняет редактор).
- Horiz scroll: `scroll` + ожидание `transform: translate(-scrollLeft, …)`, выделение и фрагмент в paint (не `textContent.slice` хвоста).

## PAINT-02 «Сети»

Pad 160 строк + scroll 0; цель по последнему `green_/red_` вне viewport; jump из панели.

## История

| round | PAINT | full |
| --- | --- | --- |
| r14 | 19/0 | 1160/0 |
| r15 | 19/0 | 1160/0 |