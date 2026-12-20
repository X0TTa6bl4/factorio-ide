# Приёмка 0020/0010 (Grok r3, правки BG-01)

## Прогоны (2026-12-18)

| Команда | Результат |
| --- | --- |
| `node --test test/browser/background-project-analysis.test.mjs` (Docker) | **5/5**, ~36.6 s |
| `./dev/f-logic test` | **831/831** |
| `./dev/f-logic test:full` | **exit 0** |

## BG-01 (исправление)

- Вставка `// note\n` перед **первым** `Constant(` (блок **C1**), не `lastIndexOf`.
- Перед кликом: `details.fl-network-block__links` для `red_1` → `open = true`.
- Клик по `button[data-connection-jump]` с подписью **C1** (не `.first()`).
- Проверка: курсор на первом блоке, перед ним `// note`.

## Счётчики браузера (BG-01, `readCounters`)

После цикла ввода (пробел, комментарий перед C1, `constant: 1` → `2`), пауза 120 ms:

| Метрика | Δ от базы после `openDraft` |
| --- | --- |
| `inspectSectionsWork` | 0 |
| `buildPlan` | 0 |
| `sectionSourceKey` | 0 |
| `topologyPlanner.recalc` | 0 |
| `renderView` | 0 |

## Unit: 12× sync при том же графе (`incremental-topology.test.mjs`)

Сценарий: один раз `applyHeavyLocal`, затем 12× `sync` с заменой `constant: 2` (граф без изменений). Перед каждым циклом: `resetSectionBundleCache` + `resetInspectSectionsMemo`.

| `refreshPresentation` | `buildPlan` после heavy | `buildPlan` после 12× sync | Δ `buildPlan` | Δ `sectionSourceKey` | `connections[0].blockLabel` после 12× |
| --- | --- | --- | --- | --- | --- |
| `false` | 1 | 1 | **0** | **0** | `feed` (без обновления presentation) |
| `"light"` | 1 | 1 | **0** | **0** | `feed` (диапазоны/подписи обновляются через `refreshEditorTopologyPresentation`) |

Источник: `node dev/tmp-sync-metrics.mjs` в образе `f-logic-dev:1.56.1` (скрипт одноразовый, не в репозитории).

## Прочие BG (факт из прогона 5/5)

| Тест | Наблюдение |
| --- | --- |
| BG-02 | До ~850 ms после серии портов `recalc` не растёт; после debounce **+1**; откат red_2→red_1 — **0** доп. recalc |
| BG-04 | После `DEBOUNCE_MS+200` на `red_output: red_` — те же `wireIds`/`owner`, число блоков панели; после `red_9` — панель не пустая |
| BG-03 / BG-05 | без изменений в этом раунде |

## Смена направления порта

- Браузер: не дублируем на `Constant` (нет входов); `red_output`→`red_input` — **unit** `incremental-topology.test.mjs` («смена направления red_output→red_input…»).