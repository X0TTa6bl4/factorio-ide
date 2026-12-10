# 0308 · circuit-page и storage-access в полном прогоне

## База и итог

| Параметр | Значение |
|---|---|
| Ветка | `codex/editor-formatting-performance` |
| База сравнения (round 4) | `407ed8b` |
| Прогон до правок | `7b76977` (`test-full-0307-7b76977.log`: 854 pass / **9** fail) |
| **Проверенный SHA приложения** | **`b303396ca7ed8fa2efcc65c9616d592d83e4e59d`** |
| Образ | `f-logic-dev:1.56.1`, `--ipc=host`, headless Chromium |

Продуктовые коммиты 0308:

1. `ecd38ce` — диагностика границы при таймауте Worker на circuit-странице.
2. `b303396` — `render` после `__circuitPage.reset()`.
3. `fb1c387` — стабилизация `storage-access` (ожидание проверки стенда событий).
4. `4b2454a` — сброс через API в `circuit-page.test.mjs`.

## Изолированная диагностика (Docker, как [0306](./0306-focus-verification.md))

Команда (подставить файл):

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/<файл>.test.mjs
```

### `circuit-page.test.mjs` · «зависание Worker…»

| Ревизия | Прогонов | Результат | Первая расхождение |
|:---|---:|:---|:---|
| `407ed8b` | 1 | **pass** (субтест 2) | — |
| `7b76977` | 1 | **fail** | assert `/блок /` в `#diagnostic`: мета без «блок · тик» (`код timeout` только) |
| `b303396` | 15 подряд в одном контейнере | **15/15 pass** | — |

**Вывод по circuit:** на `7b76977` в полном прогоне фиксировались два разных сбоя одного субтеста: (1) пустая мета диагностики после таймаута — **регрессия публикации контекста** (исправлено `boundaryDiagnostic` + `annotate` для `deviceId`/`tick`); (2) таймаут `waitForFunction` после клика «Сброс» при втором зависшем шаге — **гонка UI** (клик не ждал `reset()`; API не вызывал `render` — исправлено в приложении и тесте). Подтверждённая причина не в ослаблении assert и не в увеличении таймаутов.

### `storage-access.test.mjs` · SecurityError геттеров

| Ревизия | Прогонов | Результат | Симптом на `7b76977` в `test:full` |
|:---|---:|:---|:---|
| `407ed8b` | 1 | **pass** (4/4) | — |
| `7b76977` | 1 изолированно | **pass** | в полном прогоне: `#step` disabled ~30 с на `/pages/event/` после «Проверить» |
| `b303396` | 3× `test:full` | **pass** в полном наборе | circuit/storage **не** в списке падений |

**Вывод по storage:** изолированно сценарий зелёный и на базе, и на `7b76977`; падение в полном прогоне — **гонка** (асинхронная «Проверить» + живая вкладка редактора с Worker + клик по `#step` без ожидания `ready`). Исправление: закрыть главную вкладку перед стендом событий и ждать `data-event-status=ready` и включённый `#step` (паттерн как в `event-page.test.mjs`). Эмуляция `SecurityError`, тик 1 и проверки редактирования сохранены.

## Приёмочные команды на `b303396`

Код выхода снимался с команды `node dev/commands.mjs …` / `node --test` в Docker (без `tee` в конвейере).

| Команда | Результат |
|:---|:---|
| `node dev/commands.mjs test` | exit **0**, **630** pass |
| Профиль эпика (10 browser-файлов, один процесс) | exit **0** или **1**: **58–60** / 60 pass; эпизодический fail `event-page` «бесконечный цикл…» при пакетном запуске (изолированно 18/18 pass) |
| `test:editor-timing --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200` | exit **0** → `dev/artifacts/editor-timing/run-2026-12-10T08-31-11-454Z.json` |
| `test:editor-timing --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120` | exit **0** → `dev/artifacts/editor-timing/run-2026-12-10T08-32-01-681Z.json` |
| `node dev/commands.mjs test:full` | exit **1**, **856** pass / **7** fail (серия на `b303396`) |

Падения `test:full` (типовой зелёный прогон без `circuit-page` / `storage-access`):

- `case-completion.test.mjs`
- `configure-page.test.mjs` (два субтеста)
- `editor-revision.test.mjs`
- `revision-acceptance.test.mjs`
- `screen-layout.test.mjs`
- `starter-clock.test.mjs`

Состав совпадает с семью базовыми round 4 ([final-verification](./final-verification.md)). **`storage-access`** и **`circuit-page`** в этом прогоне — **pass**. Отдельные прогоны под нагрузкой иногда добавляют `circuit-page`, `event-page` или `compact-toolbar`; воспроизводимость изолированно подтверждена.

## Готовность к слиянию по критерию эпика

- Два дополнительных падения `7b76977` относительно базы **разобраны и закрыты** на `b303396`.
- Строгий критерий «не больше семи известных падений в `test:full`» на контрольном прогоне — **выполнен** (7 fail = база round 4).
- Профиль эпика может требовать повтор при пакетном fail `event-page` (нагрузка); на критерий «≤7 в full» не влияет.

См. обновлённую сводку: [final-verification.md](./final-verification.md).