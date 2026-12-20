# 0100 — TESTS: доказательства BASE-01.01 и BASE-01.03 (rev.02 после grok-0100-tests-01)

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`.

## Переиспользовано vs перезапущено

| Действие | Источник |
|---|---|
| Переиспользовано | Журналы unit/full, `snapshot-manifest.json`, копия, принятый `verify-snapshot-manifest-control.json` (23:38:34Z) |
| Перезапущено (read-only) | `collect-isolation-write-baseline.mjs`, `verify-isolation-write-paths.mjs`, `verify-host-app-availability.mjs` (Docker serve 4178, mount **host** repo), агрегатор `verify-isolation-host-control.mjs` |
| Не делалось | `prepare-isolated-snapshot`, `test:full`, `collect-snapshot-manifest`, пересъёмка unit/full |

**Примечание:** повтор `verify-snapshot-manifest-control` из хоста при drift `dev/commands.mjs` **не** перезаписывает принятый JSON — см. `note` в файле.

---

## Таблица по ID

### BASE-01.01

| Поле | Значение |
|---|---|
| Артефакт | `verify-snapshot-manifest-control.json` (зафиксированный PASS), `snapshot-manifest.json`, `copy-manifest.json` |
| Утверждение | 77 dirty-focus, хеши host↔copy на снимке, HEAD, пропуск `dev/commands.mjs` в перечне |
| Команда | Docker `node …/verify-snapshot-manifest-control.mjs` |
| Факт | `hashAligned: true`, `detectsOmittedSkip: true` в принятом JSON |
| RED | hash mismatch → exit 1; симуляция пропуска в списке → `detectsOmittedSkip` |
| Ограничение | Живой host может разойтись с копией по `dev/commands.mjs` после съёмки; снимок опирается на зафиксированный прогон |

### BASE-01.03

| Поле | Значение |
|---|---|
| Артефакты | `isolation-write-path-baseline.json`, `verify-isolation-write-paths.json`, `verify-host-app-availability.json`, `verify-isolation-host-control.json`, `isolated-control-report.json`, `isolated-test-full-report.json` |
| **Unit** | Host lcov mtime = эталон; в копии на момент unit c8 не писался (`coverageWrittenInCopy: false`); focus pages/src = копия снимка |
| **Browser** | Host historical PNG/0020/archive mtime/sha = эталон host; в копии acceptance PNG переписаны (mtime ≥ preparedAt, bytes ≠ host) |
| **c8** | Host lcov неизменен; в копии `lcov.info` 619814 B после full |
| **Доступность** | Host mount: HTTP 200 `…/factorio-ide/pages/configure/`, `…/ui/`; entry `pages/*/index.html` host sha = copy |
| Отрицательный контроль | In-memory tamper в `verify-isolation-write-paths.mjs`: host media → `browser.pass` false; host coverage → `unit`+`c8` false; нет lcov в копии → `c8` false; mount scripts → только `isoTree` |
| Drift | `dev/commands.mjs` на host новее копии снимка — документировано в `phases.unit.devCommandsSnapshotDrift`, не от изолированных прогонов |
| Противоречие unit/c8 | Исправлено: `isolated-control-report.json` → `coverageWrittenInCopy: false`, `liveCopyStateNote` для lcov после full |

---

## Команды контроля (из корня репозитория)

```sh
node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/verify-isolation-write-paths.mjs
F_LOGIC_PORT=4178 node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/verify-host-app-availability.mjs
node .cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/verify-isolation-host-control.mjs
```

**Стоп** — повторное ревью Grok `grok-0100-tests-02.md`.