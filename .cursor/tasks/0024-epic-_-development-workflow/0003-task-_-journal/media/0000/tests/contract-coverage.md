# Покрытие контракта TESTS 0003 (попытка 5)

Источник: `SUBTEST` и `FAIL` в [p03.log](runs/0100/5-p03/p03.log), сводка [p03-summary.json](runs/0100/5-p03/p03-summary.json). Исправления T03-4 и T03-6 по [grok-0000-tests-04.md](reviews/grok-0000-tests-04.md).

CLI RED: `INVALID` / `unknown_command` / `data.op` ∈ {`next`, `resume`, `step-start`, `step-complete`}. Digest W03-01-x читается только из `workflow_v2.revision.content_revision_digest_for_path`; `next`/`resume` не зондируют версию. Смена norm-version — вход той же функции для пути постановки. W03-03-a/c после события оставляют оборванный YAML задачи.

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Наблюдаемая граница | Команда |
|---|---|---|---|---|---|---|
| next резервирует и начинает задачу | AC-01 | `W03-01-base` | задача in-progress, шаг planned, updated, журнал, seq | шаг/галочка на старте | YAML задачи/шага, карта, журнал | P(03) |
| повтор requestId | AC-01 | `W03-01-a` | replay=true, одно событие | второе событие | журнал и байты | P(03) |
| step-complete без evidence | AC-01 | `W03-01-b` | step-start исполнителя | отказ по evidence | журнал и YAML | P(03) |
| тот же requestId, иные данные | AC-01 | `W03-01-c` | — | отказ, без второго события | журнал | P(03) |
| обрыв до публикации | AC-01 | `W03-01-d` | прежние байты | новое событие | events dir копии | P(03) |
| содержательный digest | AC-01 | `W03-01-x-*` | status/updated/галочка сохраняют digest; правки и norm-version меняют digest пути | нет функции 0003; sidecar; зонд next | digest пути постановки | P(03) |
| двойной status / проекция без журнала | AC-01 | `W03-01-x-double-status`, `projection-without-journal` | — | `next` BLOCKED | CLI next | P(03) |
| гонка next | AC-02 | `W03-02-a/b` | 1 OK + 1 DENIED, затем WAIT | две выдачи | assignment, registers | P(03) |
| счётчик create | AC-02 | `W03-02-x` | уникальные номера, replay без третьего | публикация без резерва | paths/каталоги create | P(03) |
| обрыв YAML | AC-03 | `W03-03-a` | resume дописывает проекцию | next до recover | оборванный YAML, next BLOCKED | P(03) |
| сводка без регистрации | AC-03 | `W03-03-b` | одна регистрация | повторное применение | resume | P(03) |
| повтор recover | AC-03 | `W03-03-c` | второй applied=0 | повторный эффект | оборванный YAML, resume | P(03) |
| digest A / порчи | AC-03 | `W03-03-d`, `W03-03-x-*` | restore digest A; порчи BLOCKED | перенумерация, L1 | L1 digest, имена событий | P(03) |

| Критерий | Метод / ID | Исход attempt 5 | Наблюдение |
|---|---|---|---|
| AC-01 | test_W03_01 | 12 RED | `next`; digest только через функцию 0003 |
| AC-01 | test_W03_01_sensitivity | PASS | paired helper + next envelope |
| AC-01 | `W03-01-base` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-a` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-b` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-c` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-d` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-x-confirmed-status` | FAIL/RED | нет `workflow_v2.revision` |
| AC-01 | `W03-01-x-criterion-checkbox` | FAIL/RED | нет функции digest 0003 |
| AC-01 | `W03-01-x-map-path` | FAIL/RED | нет функции digest 0003 |
| AC-01 | `W03-01-x-example-text` | FAIL/RED | нет функции digest 0003 |
| AC-01 | `W03-01-x-norm-version` | FAIL/RED | нет функции digest 0003; sidecar не пишется |
| AC-01 | `W03-01-x-double-status` | FAIL/RED | `unknown_command` `next` |
| AC-01 | `W03-01-x-projection-without-journal` | FAIL/RED | `unknown_command` `next` |
| AC-02 | test_W03_02 | 3 RED | гонка/WAIT/`create` |
| AC-02 | test_W03_02_sensitivity | PASS | wait mock + next envelope |
| AC-02 | `W03-02-a` | FAIL/RED | `unknown_command` `next` |
| AC-02 | `W03-02-b` | FAIL/RED | `unknown_command` `next` |
| AC-02 | `W03-02-x` | FAIL/RED | create опубликовал `0002` без окна резерва |
| AC-03 | test_W03_03 | 8 RED | обрыв YAML, recovery, digest A |
| AC-03 | test_W03_03_sensitivity | PASS | recover mock + resume envelope |
| AC-03 | `W03-03-a` | FAIL/RED | YAML оборван; `unknown_command` `next` |
| AC-03 | `W03-03-b` | FAIL/RED | `unknown_command` `resume` |
| AC-03 | `W03-03-c` | FAIL/RED | YAML оборван; `unknown_command` `resume` |
| AC-03 | `W03-03-d` | FAIL/RED | `unknown_command` `resume` |
| AC-03 | `W03-03-x-restore-snapshot` | FAIL/RED | `unknown_command` `resume` |
| AC-03 | `W03-03-x-corrupt-digest` | FAIL/RED | `unknown_command` `resume` |
| AC-03 | `W03-03-x-delete-mid-event` | FAIL/RED | `unknown_command` `resume` |
| AC-03 | `W03-03-x-substitute-prev` | FAIL/RED | `unknown_command` `resume` |

Preview attempt 5: 14 файлов — [preview-includes.md](preview-includes.md) (байты списка не менялись).
