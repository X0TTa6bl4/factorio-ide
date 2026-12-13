# Fix-up 0009: точная проверка U03 и итоговая приёмка

## Снимок

| Поле | Значение |
| --- | --- |
| `git rev-parse HEAD` | `cd83a275bea02522411202ccdbec9e5756e88099` |
| Ветка | `codex/editor-formatting-performance` |
| `captureId` | `0009-cd83a275bea0-2026-12-12T13-00-07-000Z` |
| Коммиты серии | `cd83a27` (U03), отчёт — этот коммит |
| База контроля до правки | `c0fd4decc8c1b56b2b6b0c267adee0f6394ce911` |
| Комплект артефактов | `dev/artifacts/acceptance-0009/capture/` |
| Исторический комплект 0008 | `dev/artifacts/acceptance-0008/`, отчёт [0006-0008-formatter-review-proof.md](0006-0008-formatter-review-proof.md) |

## Контроль дефекта U03 (до правки, `c0fd4de`)

| Прогон | Команда | exit | Результат |
| --- | --- | ---: | --- |
| F01 с `1` | `docker run … node --test --test-name-pattern="матрица U03" test/browser/event-page.test.mjs` | **0** | 1/1 |
| F01 с `10` в RAW и NEAT, ожидание `1` | то же во временном worktree `dev/artifacts/acceptance-0009/u03-worktree-buggy` | **0** | 1/1 — ложноположительный контроль |

Логи: `dev/artifacts/acceptance-0009/u03-control-before-original.log`, `u03-control-before-ten.log`. Строки подмены: `dev/artifacts/acceptance-0009/u03-control-fixture-lines.md`.

## Исправление и чувствительность (после `cd83a27`)

`assertSignalA` ждёт границу тика `1`, единственную строку `#red-body tr[data-channel="signal-A"][data-type="virtual"]` и точный текст ячейки `td`.

| Прогон | exit | Результат |
| --- | ---: | --- |
| F01 с `1`, штатная фикстура | **0** | 1/1 |
| F01 с `10` в обеих версиях, ожидание `1` | **1** | timeout в `assertSignalA` |
| A=`10`, B=`1`, ожидание A=`1` | **1** | timeout (не путает с соседним сигналом) |
| U01–U05 (`--test-name-pattern="матрица U"`) | **0** | 6/6 |

## Чек-лист 0008 на `cd83a27`

| Пункт | Команда / артефакт | exit | Счётчики |
| --- | --- | ---: | --- |
| Unit-матрица | `node --test` два файла форматтера | **0** | 17 / 0 |
| U01–U05 | см. выше | **0** | 6 / 0 |
| Все unit | `./dev/f-logic test` | **0** | 673 / 0 / 0 |
| Профиль 0016 (10 файлов, concurrency=1) | `profile-run.log` | **0** | 94 / 0 |
| Стенд code | `test:editor-timing --phase=code …` | **0** | JSON `editor-timing-code.json`, `appSha` = cd83a27… |
| Стенд events (P01) | `test:editor-timing --phase=events …` | **0** | JSON `editor-timing-events.json` |
| `test:full` | `./dev/f-logic test:full` | **1** | **914 / 7 / 0** (канонический лог — повтор attempt2; attempt1 дал 913/8 из‑за нестабильного `global-section-ui`) |
| Валидатор | `verify-acceptance-bundle.mjs` | **0** / bad SHA **1** | `validator-ok.log`, `validator-bad.log` |

### P01 (events, 120 строк)

| Метрика | До (0008, `c4e81d2`) | После (0009, `cd83a27`) |
| --- | ---: | ---: |
| Чистый format median | 2.3 ms | 5.7 ms |
| Кнопка 1024 no wrap `[0]` handler | 26.6 ms | 30.6 ms |
| Кнопка 1024 no wrap `[1]` frame2 | 48.4 ms | 50.4 ms |

Семь падений `test:full` совпадают с набором на `407ed8b` / повтором 0008 (case-completion, configure-page, editor-revision, revision-acceptance, screen-layout, storage-access; в логе — те же заголовки сценариев).

## Коммиты

1. `cd83a275bea02522411202ccdbec9e5756e88099` — `test(browser): [0016/0007/0009] точная ячейка signal-A в U03`
2. *(текущий)* — отчёт, скрипт захвата, статусы задач

## Итог

Критерии fix-up 0009 и обязательный чек-лист 0008 на одном чистом SHA выполнены. Блокеров нет.