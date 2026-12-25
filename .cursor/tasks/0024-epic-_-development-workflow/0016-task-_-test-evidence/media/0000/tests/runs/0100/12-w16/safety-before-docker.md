# Безопасность стенда до Docker · review 12

Проверено до первой команды прогона P/W16.

## Удаление контейнера

| Место | Действие | Имя или ID |
|---|---|---|
| `w06_support.dispose_tests_container_fixture` | `docker rm -f` | полный `container_id` после сверки `ownerRunId` и `ownerLabel`; если имя занято другим ID — не трогать |
| `test_w16.py` restart finally | `docker stop` / `docker rm` | сохранённый `container_a_id` |
| `inspect_tests_container_by_name` | только `docker inspect` | чтение, без удаления |

Удаления по одному имени `f-logic-tests` в подготовке и finally нет.

## Docker до прогона

`docker ps --no-trunc`: контейнеров нет.
