# Безопасная очистка Docker (W16-02) перед TESTS 0018 attempt 6

Проверено перед Docker-нагрузками attempt 6: `docker ps --no-trunc` пуст.

| Место | Удаление | Условие |
|---|---|---|
| `workflow_v2/test_run._cleanup_owned_container` | `docker rm -f` по полному `cid` | сверка `id` / `ownerRunId` / `ownerLabel` с lock; при несовпадении не удалять |
| `w06_support.dispose_tests_container_fixture` | `docker rm -f` по сохранённому `container_id` | сверка owner; если имя занято другим ID — не трогать замену |

Статический контроль: `verify_docker_cleanup_source`. W16-02 запускается первым методом P(18) `test_W18_00_docker_and_meta` / subtest `W18-meta-docker-w16-02` до остальных Docker-нагрузок той же выборки.

Фильтр W16-02: `-k test_W16_02` (методы, не subTest ID).
