# Проверка [0016/0005]

## Изменения

- `pages/code-paint.js` — кэш границ сегментов по физическим строкам и `changedLineSpan`; инкрементальный `measureSource` при локальной правке; `paintOnly` при смене только отметок; сброс кэша при смене геометрии; счётчик `data-line-measures` на слое; при выключенном переносе всегда `paintFlat`.
- `test/unit/editor/code-paint.test.mjs` — границы `changedLineSpan`.
- `test/browser/code-paint-wrap-incremental.test.mjs` — один символ на 300 строках и диагностика без повторного измерения.

## Команды

| Команда | Результат |
|---|---|
| `./dev/f-logic test` | unit, включая `code-paint.test.mjs` |
| `node --test test/browser/code-paint-wrap-incremental.test.mjs` (в образе `f-logic-dev`) | exit 0 |
| `node --test test/browser/editor-analysis.test.mjs test/browser/display-settings.test.mjs` | exit 0 |
| `./dev/f-logic test:editor-timing -- --sizes=50,200 --reps=3 --ui-max=1200` | exit 0; JSON `dev/artifacts/editor-timing/run-2026-12-09T05-54-43-364Z.json` |

## Один символ с переносом: до vs после (медиана handler, мс)

Источник «до»: [before.md](../../0001-task-_-editor-performance-baseline/media/before.md) (7 повторов, база до 0002–0005).  
Источник «после 0005»: `run-2026-12-09T05-54-43-364Z.json` (3 повтора, код с правкой 0005 в рабочей копии).

### Код комбинаторов

| Строк | 1024, с переносом | 390, с переносом |
|---:|---:|---:|
| 300 | 309,6 → **103,8** | 402,9 → **111,1** |
| 1200 | 3308 → **263,7** | 3708,1 → **300,6** |

### Код событий

| Строк | 1024, с переносом | 390, с переносом |
|---:|---:|---:|
| 300 | 722,5 → **281,9** | 881,5 → **82,3** |
| 1200 | 5248,7 → **425,1** | 5613,5 → **306,0** |

На 1200 строках с переносом выигрыш в основном за счёт переиспользования измерений; кнопка «Форматировать» и полная заливка по-прежнему проходят полный пересчёт и DOM (см. `format` / `paste` в том же JSON). На событиях разброс сильнее (1 из 3 повторов ещё попадает в секунды) — для приёмки [0006](../0006-task-_-editor-performance-acceptance/0000-editor-performance-acceptance.md) имеет смысл `--reps=7`.

## Ограничения

- `data-line-measures` — тестовый и диагностический счётчик, не API продукта.
- Построение `renderWrapped` и `paintGutter` при полной смене текста или первом включении переноса не оптимизировалось в этой задаче.