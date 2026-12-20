# Проверка fix-up 0007 — производительность вложенных блоков

Рабочая копия: ветка `codex/editor-formatting-performance`, незакоммиченные правки 0005–0007 (`src/event-editing.js`, стенды P03).

## P03 — процедура

Генератор и прогон:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node test/browser/performance/editor-timing/bench-p03.mjs
```

Фикстура: `test/browser/performance/editor-timing/nested-event-source.mjs` — повторяющиеся группы (`switch`, локальный `if`, комментарии, `Network.red_1.set(Signal.Signals.signal_A, 1)`).

| Ключ | Групп | Строк |
|------|------:|------:|
| short | 6 | 94 |
| medium | 66 | 994 |
| long | 266 | 3994 |

Каретка в замере: середина текста (`pure-timing.mjs`). Прогрев 2 (5 для ≥4800), повторов 10.

Эталон независимого ревью (другие точные размеры): 104 → **0,95→1,11** мс, 1004 → **3,37→12,11** мс, 4004 → **13,63→155,02** мс.

### Медианы `format` (мс) — до оптимизации opaque (после 0006)

| Размер | до 0007 |
|--------|--------:|
| 94 | 1,6 |
| 994 | 11,8 |
| 3994 | **114,6** |

### Медианы `format` (мс) — после 0007 (индекс opaque spans)

| Размер | после 0007 |
|--------|-----------:|
| 94 | 1,3 |
| 994 | 3,6 |
| 3994 | **19** |

### Тот же P03 на `1d917de` (только `src/event-editing.js`, без раскладки блоков)

| Размер | 1d917de |
|--------|--------:|
| 94 | 1,0 |
| 994 | 2,5 |
| 3994 | 11,0 |

Качество на medium: формат меняет текст, идемпотентность ✓, диагностик 0. SHA256 short после форматирования: `4e77f4187e60f4b3b18b716534af32218869d5abd4b4bb9c4553115d21b9a6b8`.

## P02 — плоское тело (после 0007)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/workspace" -w /workspace \
  f-logic-dev:1.56.1 node --input-type=module -e "
import { measurePureEvents } from './test/browser/performance/editor-timing/pure-timing.mjs';
function p02Body(n) {
  const row = 'Network.red_1.set(Signal.Signals.signal_A, 1);';
  return 'export class Bench extends EventCombinator {\\n\\tmain() {\\n\\t\\t' + Array(n).fill(row).join('\\n\\t\\t') + '\\n\\t}\\n}\\n';
}
for (const n of [120, 1200, 4800]) console.log(n, measurePureEvents(p02Body(n), 10).format);
"
```

| Строк | median format мс |
|------:|-----------------:|
| 120 | 1,0 |
| 1200 | 10,2 |
| 4800 | 44,0 |

Сопоставимо с [0005 proof](0005-event-formatter-matrix-proof.md) (≈2,3 / 11,4 / 49,4).

## P01 — стенд событий (после 0007)

```sh
./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120
```

- exit code: `0`
- артефакт: `dev/artifacts/editor-timing/run-2026-12-12T10-20-19-544Z.json`
- pure `format` на 120 строках: **3,1** мс (median)
- кнопка `formatButton`: `measured`, 3/3 на ширинах 1024 и 390

## Код

Предвычисление `collectOpaqueSpans` + бинарный поиск вместо `tokens.some` в `offsetInsideOpaqueToken` / `gapHasOpaqueBetween` на каждой границе блока (`src/event-editing.js`).

## Unit

```sh
./dev/f-logic test
```

- exit code: `0`, pass **672**, fail 0 (включая `стенд P03` в `event-formatting-matrix.test.mjs`).