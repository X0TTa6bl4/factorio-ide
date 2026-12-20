# Grok: IMPLEMENTATION 01 — 0023/0001/0500
- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0500-ui-samples.md` · **Родитель:** `0000-pilot-baseline.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **Объём:** полное · **Предыдущая сводка этапа:** нет · **TESTS PASS:** [grok-0500-tests-02.md](./grok-0500-tests-02.md) `SHA256=4c3edd9ff899b0a441d2699596e22fa1ba96f7bdeb20753af7151481e9af5602`
- **Версия:** снимок `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Credit [baseline-performance-protocol-credit-01.json](./baseline-performance-protocol-credit-01.json) `capturedAt` 2026-12-20T01:56:53.163Z sha256 `89658ee15c99b9222f8aa5f808c19245aeeb2123c6186de19132187fee1f2435`. Отчёт [0500-implementation-report.md](./0500-implementation-report.md). `check` манифеста: файла `0500-tests-manifest.json` нет. Текущий preview тех же 14 входов: `5392d4fbad4233faf8cb23b5d06cd8ddf23af9215398a497e374c3ac84bc2fe9`.

## Блокеры

### 0500-I01 — после TESTS PASS изменён утверждённый verify
- **Место:** [verify-ui-credit-sampling.mjs](./verify-ui-credit-sampling.mjs); host и `isolated-snapshot/tree` совпадают. mtime 2026-12-20T04:28:21+03, позже сводки TESTS 02 (04:27:38+03).
- **Критерий:** IMPLEMENTATION не меняет утверждённые проверки; версия = TESTS PASS. При смене состава или содержимого шаг возвращается на TESTS.
- **Факт:** TESTS PASS зафиксировал credit-verify `864f7bfab81218eb9a6cffaca7d0234fbd75a9af60121068d909f771da1239ee`. Сейчас `a29bed2adc23a150b782a416e5734d5c1546f2ec8d51a0e13f0c78233989cd9a`. В скрипт добавлены `CREDIT`/`MIN_CREDIT_REPS`, `auditCreditSeriesPayload`, `creditSeriesGreen` и `implementationGreen`. Preview `4c3edd9f…` больше не воспроизводится (`5392d4fb…`). Драйвер `351568ef…`, validation `7963d63b…`, protocol-verify `8cf28708…` и control `a74ca959…` совпали с TESTS PASS.
- **Первый шаг:** вернуть шаг на TESTS. Не считать текущий verify утверждённым. Либо восстановить файл с хешем TESTS PASS и подтвердить 30 повторов по credit JSON без смены проверок, либо предъявить новый состав verify на повторное ревью TESTS.
- **Проверка:** sha256 `verify-ui-credit-sampling.mjs` совпадает с принятым TESTS PASS; preview/`check` дают тот же `SHA256`, что в сводке TESTS; после нового PASS повторить затронутый verify и ревью IMPLEMENTATION.
