# Общая приёмка fix-up 0006–0008 (матрица форматтера)

## Снимок

| Поле | Значение |
| --- | --- |
| `git rev-parse HEAD` | `c4e81d2e0a8c0d0fcdba1cc0ca40c5dbdfe645a0` |
| Ветка | `codex/editor-formatting-performance` |
| `captureId` | `0008-c4e81d2e0a8c-2026-12-12T10-30-00-000Z` |
| Образ | `f-logic-dev:1.56.1` |
| Примечание | Рабочая копия: незакоммиченные правки 0005–0008 (`src/event-editing.js`, матрица, browser/unit-тесты, стенд P03). PNG в сторонних `.cursor/tasks/*` обновились побочно от `test:full` и на прогоны 0008 не влияют. |

Предшествующие отчёты: [0006 S04](0006-s04-indent-proof.md), [0007 P03](0007-nested-formatting-performance-proof.md), [0005 матрица](0005-event-formatter-matrix-proof.md).

Комплект артефактов (логи, JSON, манифест): `dev/artifacts/acceptance-0008/`.

## Unit-матрица (F01–F16, S01–S15, E01–E06)

| Команда | exit | pass / fail |
| --- | ---: | --- |
| `./dev/f-logic test unit test/unit/editor/event-editing.test.mjs test/unit/editor/event-formatting-matrix.test.mjs` | **0** | 673 / 0 (в составе полного `test`) |

Отдельный целевой прогон двух файлов: зелёный. S04 с табами/2/4 пробелами, F15/F16 — в `event-formatting-matrix.test.mjs`.

## U01–U05 (оба редактора)

| ID | Тест | Страница | Утверждение |
| --- | --- | --- | --- |
| U01 | `матрица U01: F01 формат, хоткей и undo/redo на странице событий` | event-page | F01, хоткей без второй правки, undo/redo и выделение |
| U02 | `матрица U02: F16 формат, повтор, undo и redo в редакторе схемы` | схема (events-editor-ui) | F16, идемпотентность, каретка, одна история |
| U03 | `матрица U03: шаг F01 до и после форматирования на странице событий` | event-page | signal A = 1 на границе 1 до и после format |
| U04 | `матрица U04: форматирование S01 не сбрасывает активный прогон` | event-page | no-op format: текст, тик, run-meta, сигналы |
| U05 | `матрица U05: E01…` / `матрица U05: E06…` | event-page + схема | ошибка и текст сохранены после format |

Прогон:

```sh
docker run ... node --test --test-concurrency=1 --test-name-pattern="матрица U" \
  test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs
```

exit **0**, 6 / 6.

## P01–P03

| ID | Источник | Краткий результат |
| --- | --- | --- |
| P01 | стенд events + JSON ниже | pure format median **2.3** ms (120 строк); кнопка 1024 без wrap handler **[0]=26.6** ms, frame2 **[1]=48.4** ms |
| P02 | [0007 proof](0007-nested-formatting-performance-proof.md) + повтор на снимке | 120 / 1200 / 4800 строк — без деградации к 0005 |
| P03 | `bench-p03.mjs` на снимке | 94→**1.5** ms, 994→**4** ms, 3994→**19.9** ms; quality changed+idempotent |

## Полный unit

| Команда | exit | pass / fail / cancelled |
| --- | ---: | --- |
| `./dev/f-logic test` | **0** | 673 / 0 / 0 |

Лог: `dev/artifacts/acceptance-0008/test-run.log`.

## Профиль 0016 (10 файлов, concurrency=1)

| Команда | exit | pass / fail |
| --- | ---: | --- |
| см. [0311](../0006-task-_-editor-performance-acceptance/0311-verify-acceptance-artifact-revisions.md) | **0** | **94** / 0 |

Лог: `dev/artifacts/acceptance-0008/profile-run.log` (включая оба editor-файла с U-сценариями).

## Стенд code + events (0311)

| Фаза | exit | JSON (`appSha` = c4e81d2…) |
| --- | ---: | --- |
| code 1200 wrap 1024/390 | **0** | `dev/artifacts/acceptance-0008/editor-timing-code.json` |
| events 120 1024/390 | **0** | `dev/artifacts/acceptance-0008/editor-timing-events.json` |

Медианы format (кнопка, `median[0]` handler / `[1]` frame2 / `[3]` input):

| Ячейка | [0] | [1] | [3] |
| --- | ---: | ---: | ---: |
| code / 1024 wrap | 190.5 | 240.4 | 0 |
| code / 390 wrap | 193.1 | 237.3 | 0 |
| events / 1024 no wrap | 26.6 | 48.4 | 1 |
| events / 390 wrap | 276.8 | 295.5 | 1 |

`formatButton.completed=3` на измеренных ячейках. Порог 2× от `407ed8b` для code 1200 wrap **выполнен**.

## test:full

| Команда | exit | pass / fail / cancelled |
| --- | ---: | --- |
| `./dev/f-logic test:full` | **1** | **914 / 7 / 0** |

Семь падений совпадают с согласованной базой `407ed8b` (case-completion, configure-page×2, editor-revision, revision-acceptance, screen-layout, storage-access). Лог: `dev/artifacts/acceptance-0008/test-full-run.log`.

## Валидатор комплекта (0321/0324)

| Запуск | exit |
| --- | ---: |
| `verify-acceptance-bundle.mjs dev/artifacts/acceptance-0008/acceptance-manifest.json` | **0** (`acceptance-bundle: ok (c4e81d2…)`) |
| то же с `expectedSha` из нулей | **1** (несовпадение `appSha` в JSON) |
| `./dev/f-logic test` (включает `acceptance-bundle-verify.test.mjs`) | **0** |

Манифест: `dev/artifacts/acceptance-0008/acceptance-manifest.json`. Записи захвата: `*.record.json` в том же каталоге.

## Итог

| Критерий 0008 | Статус |
| --- | --- |
| Матрица unit + U01–U05 | **да** |
| Профиль 0311 + стенды + test + test:full ≤7 | **да** |
| CLI валидатор | **да** |

Блокеров для закрытия 0006–0008 и родительской 0007 на этом снимке нет.