# Историческая сверка 0015–0017 (TESTS 0018, attempt 1)

Команда: `python3 -B .cursor/scripts/test_manifest.py check-commit --task <корень> --commit <SHA>` из корня проекта.

| Задача | SHA закрытия | Статус | review | count | sha256 манифеста |
|---|---|---|---|---|---|
| [0015](../../0015-task-_-cli-lifecycle/0000-cli-lifecycle.md) | `3544e92da914ac32f46a2da3179f359e38557437` | historical_ok | 10 | 52 | `697c66b29213348f8a1a35f72a1fb8b4643822a46b194fe6c168d7bd53018c05` |
| [0016](../../0016-task-_-test-evidence/0000-test-evidence.md) | `684428e82b47d00e1e57b4593ea6565d12ab040d` | historical_ok | 12 | 75 | `fe376d64ae004459bda6ebb28cb9251bfaff1db5057100973f06ec95a76fa5d5` |
| [0017](../../0017-task-_-workflow-effects/0000-workflow-effects.md) | `25588985116f8ea869704bc8ac5457e4afbb0a9f` | historical_ok | 8 | 44 | `b0d5963e2fa8d447c662d0592339bb7893d6b686fba19161bcab0f55d393221e` |

Повтор подтверждён в subtest `W18-meta-historical`. Историческая сверка не заменяет текущий `check` для 0018.