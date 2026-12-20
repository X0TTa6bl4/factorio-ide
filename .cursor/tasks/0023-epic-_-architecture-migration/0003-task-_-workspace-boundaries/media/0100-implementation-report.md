# 0100 — IMPLEMENTATION: ARC-01

**TESTS PASS:** `grok-0100-tests-01.md` · `SHA256=29b44c24e0f38b1fd1ffe4286cf498d25e0bc9de68516bb65df54d6d701ea270`

## Изменения

| Файл | Суть |
|---|---|
| `dev/architecture-import-boundaries.mjs` | Политика пилота, обход `pages/configure`, проверка фикстур, изолированная загрузка входов |
| `dev/runner-test-registry.mjs` | Область `network-panel` для `architecture.test.mjs` и `editor-entry.test.mjs` |

`test/unit/architecture.test.mjs` и `test/fixtures/architecture/**` не менялись.

## Автотесты (Docker)

```sh
./dev/f-logic test:select --file test/unit/architecture.test.mjs \
  --file test/unit/editor/editor-entry.test.mjs
```

| Результат | Журнал |
|---|---|
| `7 pass / 0 fail` (4 ARC + 3 editor-entry) | [architecture-import-green.log](./architecture-import-green.log) |

## Манифест TESTS (`check`)

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  ".cursor/tasks/0023-epic-_-architecture-migration/0003-task-_-workspace-boundaries/0100-import-boundaries.md"
```

| Поле | Значение |
|---|---|
| `status` | `mismatch` (ожидаемо) |
| `changed` | только `dev/architecture-import-boundaries.mjs` (заглушка → реализация) |
| Тесты и фикстуры | без изменений (`added`/`removed` пусто) |

Проверка только замороженных тестовых входов (без dev):

```sh
python3 -B .cursor/scripts/test_manifest.py preview --task … --review 1 \
  --include test/unit/architecture.test.mjs --include test/fixtures/architecture
```

`sha256` тестовой части неизменна относительно состава в полном манифесте TESTS (14 файлов).

## ARC-01.04 — ручная проверка

| Шаг | Результат |
|---|---|
| `http://127.0.0.1:4173/` (после `./dev/f-logic serve`) | Редактор и панель «Сети» (legacy `network-panel`) открылись |
| Шаг прогона (кнопка «Шаг») | Тик `—` → `0`, сети раздела `red_1` / `signal-clock 1` обновились |
| Новый виджет | `ui/widgets/…` не подключён |

Скриншот не требовался; состояние зафиксировано в браузерной проверке агента 2026-12-20.

**Стоп** — передача на ревью Grok → `media/grok-0100-implementation-01.md`.